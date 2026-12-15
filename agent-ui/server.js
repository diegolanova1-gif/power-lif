import 'dotenv/config';
import express from 'express';
import { readdir, readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AGENTS_DIR = join(__dirname, '../.claude/agents');
const app = express();

app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: content };
  const meta = {};
  for (const line of match[1].split('\n')) {
    const [key, ...val] = line.split(':');
    if (key && val.length) {
      const v = val.join(':').trim();
      if (v.startsWith('[')) {
        try { meta[key.trim()] = JSON.parse(v); } catch { meta[key.trim()] = v; }
      } else {
        meta[key.trim()] = v;
      }
    }
  }
  return { meta, body: match[2].trim() };
}

app.get('/api/agents', async (req, res) => {
  try {
    const files = (await readdir(AGENTS_DIR)).filter(f => f.endsWith('.md'));
    const agents = await Promise.all(files.map(async f => {
      const content = await readFile(join(AGENTS_DIR, f), 'utf-8');
      const { meta, body } = parseFrontmatter(content);
      return {
        id: f.replace('.md', ''),
        name: meta.name || f.replace('.md', ''),
        description: meta.description || '',
        model: meta.model || 'claude-sonnet-4-6',
        systemPrompt: body,
      };
    }));
    res.json(agents);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/chat', async (req, res) => {
  const { systemPrompt, model, messages } = req.body;

  if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === 'your_api_key_here') {
    res.status(401).json({ error: 'Configurá ANTHROPIC_API_KEY en agent-ui/.env' });
    return;
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const stream = await client.messages.stream({
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages,
    });

    for await (const chunk of stream) {
      if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
        res.write(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`);
      }
    }
    res.write('data: [DONE]\n\n');
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
  } finally {
    res.end();
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Agent UI → http://localhost:${PORT}`));
