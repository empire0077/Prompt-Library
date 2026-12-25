import { createServer } from 'vite';

process.env.APP_URL ??= 'http://localhost:3000';
if (!process.env.DATABASE_URL) process.env.HUB_DEMO ??= '1';

const { default: app } = await import('./app');
const vite = await createServer({ server: { middlewareMode: true } });
app.use(vite.middlewares);
const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`Prompt Marketplace: http://localhost:${port}${process.env.HUB_DEMO === '1' ? ' (demo, no database)' : ''}`));
