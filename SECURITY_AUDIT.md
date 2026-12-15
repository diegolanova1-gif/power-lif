# Auditoría de seguridad — datos de pago (MOOVEN)

**Fecha:** 2026-11-23 · **Alcance:** repositorio `moove-con-web-main` (rama `fix/tenants-rls-y-redact`, base `main`).
**Método:** análisis estático del código, historial de git y `npm audit`. No se modificó código ni datos, y no se hicieron pruebas contra producción ni contra Mercado Pago o MODO.
**Stack:** Node + Express (`01-plataforma/server/demo-server.js`) desplegado en Vercel (todo pasa por Express, ver `vercel.json`), Supabase (Postgres + RLS + Auth), frontend HTML/JS vanilla, Mercado Pago (Checkout Pro + API de pagos con token de tarjeta), MODO y ARCA.

---

## 1. Resumen

| Severidad | Cantidad |
|---|---|
| Crítica | 0 |
| Alta | 4 |
| Media | 5 |
| Baja | 5 |

**Conclusión:** el backend nunca recibe, guarda ni registra en logs el número de tarjeta, el CVV ni el vencimiento: solo le llegan el token de Mercado Pago y los últimos 4 dígitos. Los montos se calculan en el servidor y cada pago se verifica con Mercado Pago o MODO antes de darlo por bueno.

Los riesgos reales están en otros cuatro lugares:
1. **El formulario de débito es propio:** la tarjeta se escribe en campos de la página de MOOVEN y no en campos seguros de Mercado Pago. Con la CSP actual, cualquier XSS o un CDN comprometido puede copiar los datos de la tarjeta.
2. **Los endpoints de pago no tienen límite de uso:** permiten probar tarjetas robadas usando la cuenta de Mercado Pago de un local.
3. **Las credenciales de cobro de cada local están guardadas en texto plano.**
4. **Hay dependencias con vulnerabilidades conocidas.**

> **Nota sobre RLS:** las conclusiones sobre RLS salen de `supabase/migrations/`, y esas migraciones no siempre reflejan la base real. Hay que confirmarlas con un test contra la base, y ese test necesita autorización explícita.

---

## 2. Flujo de pago (mapa)

```
Comensal (cliente/pago.html, sin sesión)
 ├─ Mercado Pago (Checkout Pro)
 │   POST /api/pago/crear ── precio recalculado (_preciarItems) ── pedido 'pendiente_mp' en DB
 │   └─ server crea preferencia en MP (Bearer = mp_access_token del local) → redirige a init_point
 │   Vuelta: POST /api/pago/confirmar {ref, payment_id} → _pagoAprobadoMP consulta a MP → _confirmarPagoRef
 │   Respaldo: POST /api/pago/mp-webhook?tid= → firma (si hay secreto) → GET /v1/payments/:id → _confirmarPagoRef
 ├─ Débito (formulario propio)
 │   Navegador: MP SDK v2 → createCardToken(PAN, CVV, venc.)  ← los datos de tarjeta van directo a MP
 │   POST /api/pago/debito {card_token, payment_method_id, card_last4, payer_email, attempt_id}
 │   └─ server: verifica tipo débito/prepaga con MP → pedido 'pendiente_mp' → POST /v1/payments
 │      (X-Idempotency-Key = attempt_id, monto del server) → aprobado → _confirmarPagoRef
 └─ MODO
     POST /api/pago/modo/crear → payment request con monto del server
     POST /api/pago/modo/confirmar | /api/pago/modo-webhook → modo.obtenerPago() → _confirmarPagoRef

Suscripción del local (merchant, con sesión)
 POST /api/subscription/checkout → preapproval MP (external_reference = tenantId del server)
 POST /api/subscription/webhook → firma (MP_WEBHOOK_SECRET) → GET /preapproval/:id → plan del tenant

Persistencia: pedidos (items, total, mesa, notas, device_id, mp_ref, metodo_pago),
ventas_historial, negocio_config.payment_config (credenciales del local, ver H3).
No se persisten: PAN, CVV, vencimiento, titular ni email del pagador.
```

---

## 3. Hallazgos (de mayor a menor severidad)

### H1 · ALTA · Formulario de tarjeta propio con una CSP permisiva (riesgo de skimming)
- **Dónde:** `03-sistema-completo/cliente/pago.html:150-160` (inputs `debito-numero`, `debito-vencimiento`, `debito-cvv`), `:685` (`createCardToken`); CSP en `01-plataforma/server/demo-server.js:~124-130`.
- **Qué pasa:** el número, el CVV y el vencimiento se escriben en inputs del DOM de moovenweb.com. La tokenización ocurre en el navegador, así que el servidor nunca ve esos datos (correcto). Pero la página corre con una CSP que permite:
  - `'unsafe-inline'` y `'unsafe-eval'`;
  - `https://cdn.jsdelivr.net`, que sirve **cualquier** paquete de npm, así que no restringe nada;
  - `https://cdn.tailwindcss.com`, un compilador que corre en el navegador.
- **Riesgo:** cualquier XSS en la carta o un script de terceros comprometido puede leer los inputs y mandar los datos de tarjeta afuera (ataque tipo Magecart). Además, en PCI DSS 4.0 el comercio queda en el alcance **SAQ A-EP** en vez de **SAQ A**, y le aplican los requisitos 6.4.3 (inventario y autorización de scripts en la página de pago) y 11.6.1 (detección de cambios en esa página).
- **Corrección:**
  1. Reemplazar los inputs propios por **Secure Fields / Card Payment Brick de Mercado Pago** (iframes alojados por MP). El PAN y el CVV dejan de pasar por el DOM de MOOVEN.
  2. Darle a `pago.html` una CSP estricta: sin `unsafe-eval`, sin jsdelivr y sin Tailwind en el navegador (CSS precompilado), solo `self` + `sdk.mercadopago.com` + MODO.

### H2 · ALTA · Endpoints de pago sin límite de uso (card testing)
- **Dónde:** `demo-server.js:4929` (`/api/pago/debito`), `:4233` (`/api/pago/crear`), `:4480`, `:4519`, `:4569`. Solo `/api/pedido` tiene `_frenarAnonimo` (`:2744-2751`).
- **Qué pasa:** cualquiera, sin sesión, puede tokenizar tarjetas con la public key del local (es pública) y mandar intentos ilimitados a `/api/pago/debito`. Cada intento cobra contra la cuenta de Mercado Pago del local y además inserta una fila `pendiente_mp`.
- **Riesgo:** sirve para validar tarjetas robadas usando la cuenta del local. MP puede bloquearle la cuenta, y se le suman contracargos y un costo reputacional. También permite llenar `pedidos` de filas basura.
- **Corrección:** aplicar `_frenarAnonimo` (o un límite más estricto, por ejemplo 5 intentos por minuto por IP y por `device_id`) a todas las rutas `/api/pago/*`, menos los webhooks. Cortar después de N rechazos seguidos por dispositivo o IP.

### H3 · ALTA · Credenciales de cobro de cada local en texto plano
- **Dónde:** `demo-server.js:4712-4735` guarda `mp_access_token`, `mp_webhook_secret` y `modo_password` en `negocio_config.payment_config` (jsonb) sin cifrar. El certificado de ARCA, en cambio, sí se cifra (`03-sistema-completo/server/services/crypto.service.js`).
- **Riesgo:** una filtración de la base, de un backup o de la service key expone los tokens de **todos** los locales. Con un `mp_access_token` se pueden consultar pagos (con el email del comprador), hacer reembolsos y crear cobros. Además, la policy `tenant_data_select` (`supabase/migrations/20260606200000_multi_tenant.sql:61`) le permite al propio comercio leer su `payment_config` con la anon key y su sesión. Un token de sesión robado (o un XSS en el panel) alcanza para sacar el token de MP.
- **Corrección:** cifrar esos tres campos con `crypto.service.js` (AES-256-GCM) al guardarlos y descifrarlos solo en memoria. Revocar el `SELECT` de `negocio_config` al rol `authenticated`: el frontend no lee esa tabla directo, todo pasa por `/api/config`. Pedirle a cada local que rote su token de MP después de la migración.

### H4 · ALTA · Dependencias con vulnerabilidades conocidas (`npm audit --omit=dev`)
| Paquete | Severidad | Impacto |
|---|---|---|
| `proxy-addr` ≤2.0.7 (vía express) | Crítica* | IP spoofing con IPv6 mapeada. *Hoy no se usa `trust proxy`, así que el impacto real es bajo.* |
| `node-forge` ≤1.4.2 | Alta | Verificación de firma RSA PKCS#1 laxa. Se usa con los certificados de ARCA. |
| `follow-redirects` 1.16.0-1.16.1 | Alta | Puede filtrar headers de credenciales en redirecciones entre orígenes (cliente HTTP del SDK de ARCA). |
| `body-parser` <1.20.9 | Alta | DoS con cuerpos comprimidos. |
| `express` / `qs` | Media | DoS. |
- **Corrección:** `npm audit fix` (todas tienen fix) y subir `express` a 4.22.x y `node-forge` a la última versión. Después, correr la suite completa.

### H5 · MEDIA · Webhooks sin firma obligatoria y sin ventana de tiempo
- **Dónde:** `01-plataforma/server/mp-firma.js:14` (`if (!secreto) return true`), `demo-server.js:4612`; `/api/pago/modo-webhook` (`:4582`) no valida firma.
- **Riesgo:** bajo para el dinero, porque los tres webhooks vuelven a consultar el pago a MP o MODO con credenciales propias y no confían en el cuerpo del aviso (correcto). Pero sin secreto cualquiera puede disparar consultas a la API de MP del local (consumo y ruido), y como no se controla la edad de `ts`, se pueden repetir avisos viejos.
- **Corrección:** exigir `mp_webhook_secret` para habilitar Mercado Pago y rechazar `ts` con más de 5 minutos de diferencia. En `/api/subscription/webhook`, que el servidor no arranque en producción sin `MP_WEBHOOK_SECRET`.

### H6 · MEDIA · `PAGO_SIMULADO=1` reabre pagos falsos en producción
- **Dónde:** `_pagoSimuladoPermitido()` en `demo-server.js` y `03-sistema-completo/server/routes/subscription.js:126`.
- **Riesgo:** si esa variable queda cargada en Vercel, cualquier comensal puede "pagar" por débito o checkout sin cobro real en **todos** los locales sin MP, y cualquier comercio puede activar el plan Pro gratis.
- **Corrección:** ignorar `PAGO_SIMULADO` cuando `VERCEL`/`RAILWAY_ENVIRONMENT` estén presentes, o al menos loguear un error fuerte al arrancar. Confirmar hoy en Vercel que la variable no exista.

### H7 · MEDIA · Página de checkout simulado servida en producción
- **Dónde:** `03-sistema-completo/cliente/mp-checkout.html` (inputs `card-number`, `card-cvv`), servida por `express.static('/cliente')` (`demo-server.js:1694`).
- **Riesgo:** es un formulario de tarjeta con estética de pago en el dominio oficial que no tokeniza ni cobra. Sirve como señuelo de phishing ("pagá acá") y confunde a quien llegue por un link viejo.
- **Corrección:** responder 404 a `/cliente/mp-checkout.html` cuando `!_pagoSimuladoPermitido()`.

### H8 · MEDIA · El límite por IP se puede evadir
- **Dónde:** `01-plataforma/server/rate-limit.js:72-75` toma el **primer** valor de `x-forwarded-for`, que manda el cliente. En Railway el proxy agrega su IP al final, así que el primer valor se puede inventar. En Vercel el contador es por instancia.
- **Riesgo:** quien rote el header se saltea los límites (agrava H2).
- **Corrección:** tomar la IP que agrega el proxy de confianza (en Vercel, `x-real-ip` o `x-vercel-forwarded-for`), y para pagos usar un contador compartido (tabla en Postgres o Upstash).

### H9 · MEDIA · Sin política de retención ni de privacidad (Ley 25.326)
- **Qué pasa:** no hay purga de `pedidos`, `ventas_historial`, `leads` ni `event_logs`, ni política de privacidad o términos publicados. Hay datos personales: email y teléfono de los dueños, CUIT, notas y `device_id` de los comensales.
- **Corrección:** definir plazos (por ejemplo, `device_id` y notas del comensal 90 días; ventas sin datos personales los años que pida la normativa fiscal), agregar un job de purga y publicar la política de privacidad y los términos. Evaluar la inscripción en la AAIP.

### H10 · BAJA · Mi redacción de logs no cubre el ticket SSE
- **Dónde:** `demo-server.js:21`. `pino-http` serializa `req.url` con el query string, así que `req.query.ticket` no aplica y `?ticket=` sigue apareciendo en el log. *(Lo agregué yo en el commit 92b7191.)*
- **Riesgo:** bajo; el ticket dura 60 segundos.
- **Corrección:** un serializer de `req` que quite el query string de `url`.

### H11 · BAJA · `card_last4` llega del cliente sin validar
- **Dónde:** `demo-server.js:4914`, `:4956`. Se usa en la etiqueta "Débito ···XXXX" que ve el local, y acepta cualquier texto.
- **Corrección:** validar `/^\d{4}$/`, o mejor usar `payment.card.last_four_digits` de la respuesta de MP, como ya hace el webhook.

### H12 · BAJA · Mensajes de error internos devueltos al cliente
- **Dónde:** varias rutas devuelven `e.message` (por ejemplo `PUT /api/config`, `demo-server.js:4225`).
- **Corrección:** mensaje genérico al cliente y detalle solo en el log.

### H13 · BAJA · HSTS sin `preload` y con 180 días
- **Dónde:** `demo-server.js:146-148` (`maxAge: 15552000`).
- **Corrección:** `maxAge: 31536000, includeSubDomains: true, preload: true` y registrar el dominio en hstspreload.org.

### H14 · BAJA · Sin MFA para cuentas de administrador
- Las cuentas con `is_admin` pueden entrar a cualquier local en modo soporte, resetear contraseñas y borrar cuentas. Activar MFA de Supabase (TOTP) para ellas y registrar cada uso del modo soporte en `event_logs`.

---

## 4. Controles verificados (correctos)

| Control | Evidencia |
|---|---|
| El PAN, el CVV y el vencimiento nunca llegan al servidor | `pago.html:701-710`: solo viajan `card_token`, `payment_method_id`, `card_last4` y `payer_email`. |
| No se guardan ni se loguean datos de tarjeta ni el email del pagador | Búsqueda en el servidor: `payer_email` solo se reenvía a MP (`:4887`). |
| Monto calculado en el servidor | `_preciarItems` en crear, débito y MODO. La preferencia y `/v1/payments` usan el total del servidor. |
| Estado del pago verificado en el servidor | `_pagoAprobadoMP` (`:1402`) exige `approved` y que `external_reference` coincida. MODO usa `obtenerPago`. Los webhooks vuelven a consultar. |
| Monto pagado ≥ pedido | `_confirmarPagoRef` (`:4381`). |
| Idempotencia | `X-Idempotency-Key` en débito, transición atómica `pendiente_mp → procesando_mp` filtrada por estado y `tenant_id`, `pedidos.id` único. |
| Firma HMAC de webhooks con comparación en tiempo constante | `mp-firma.js` (`timingSafeEqual`). |
| Secretos fuera del código y del historial | `.env` en `.gitignore` y nunca commiteado. Sin tokens `APP_USR-`, `sb_secret_`, llaves privadas ni JWT en todo `git log --all -p`. |
| `GET /api/config` no expone secretos | `:4194-4215` devuelve solo `mp_public_key` y flags. `PUT` ignora `payment_config` y `afip_config`. |
| Aislamiento entre locales | Tenant resuelto desde el JWT. `x-tenant-id` solo vale en rutas públicas. Escritura de `tenants` desde el navegador cerrada hoy (migración `20261123000000`, test `rls-tenants-update.js` en OK). |
| CSRF | No aplica: la autenticación es por header `Authorization: Bearer` y no se usan cookies de sesión. |
| CORS | Lista blanca (localhost, `*.moovenweb.com`). |
| XSS en notas del comensal | `cocina.html` usa `textContent`. `dashboard.js` usa `sanitizeHTML`. No se encontraron templates sin escapar con datos del comensal. |
| HTTPS y cabeceras | Todo pasa por Express en Vercel: Helmet con HSTS, `frameguard: sameorigin` y CSP en modo enforce por defecto en producción. |
| Cifrado en reposo | El disco de Supabase está cifrado por la plataforma. Cifrado de columna solo para el certificado de ARCA (ver H3). |

---

## 5. Plan de corrección propuesto (requiere aprobación)

| Orden | Hallazgo | Esfuerzo | ¿Toca flujo de pedidos? |
|---|---|---|---|
| 1 | H2 + H8: límite de uso en `/api/pago/*` | Bajo | Sí (middleware delante, no cambia la lógica) |
| 2 | H4: `npm audit fix` y tests | Bajo | No |
| 3 | H6 + H7: blindar el modo simulado | Bajo | No |
| 4 | H3: cifrar credenciales y revocar `SELECT` de `negocio_config` | Medio (SQL en producción + migración de datos) | No |
| 5 | H1: Secure Fields / Card Payment Brick y CSP estricta en `pago.html` | Medio-alto | Sí (pantalla de pago) |
| 6 | H5, H10-H13 | Bajo | No |
| 7 | H9, H14: retención, privacidad y MFA | Medio (incluye texto legal) | No |

**Verificaciones pendientes que necesitan tu OK** (tocan la base de producción, que es la única que hay):
- Confirmar que la RLS real de `negocio_config` coincide con las migraciones: un comercio de prueba no puede leer el `payment_config` de otro.
- Confirmar en Vercel que no exista `PAGO_SIMULADO` y que sí existan `MP_WEBHOOK_SECRET` y `AFIP_ENCRYPTION_KEY`.

---

## Estado de correcciones (2026-11-23)

| Hallazgo | Estado |
|---|---|
| H2 rate limit / card testing | Corregido en código. Falta aplicar `20261123010000_pago_intentos.sql` |
| H3 credenciales en claro | Corregido en código (`payment-secrets.js`). Falta aplicar `20261123020000_negocio_config_sin_acceso_cliente.sql` y correr `scripts/cifrar-credenciales-pago.js --aplicar` |
| H4 dependencias | Corregido (`npm audit`: 0) |
| H5 webhooks | Firma MP con antigüedad máx. 1 h, `tid` validado. MODO ya reconsulta el pago a su API |
| H6 / H7 pago simulado | Corregido |
| H8 IP falsificable | Corregido |
| H10 ticket en logs | Corregido (query string fuera del log) |
| H11 `card_last4` | Corregido (se toma de la respuesta de MP) |
| H12 errores internos | Corregido |
| H13 HSTS | 1 año. `preload` pendiente: requiere decidir y registrar el dominio |
| H1 Secure Fields | Pendiente: cambia el formulario de pago, requiere OK |
| H9 retención / H14 MFA | Pendiente: decisiones y configuración en Supabase |
