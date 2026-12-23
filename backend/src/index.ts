import express from 'express';
import cors from 'cors';
import http from 'http';
import { env } from './config/env';
import { initRedis } from './config/redis';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';
import { matchesRouter } from './routes/matches';
import { predictionsRouter } from './routes/predictions';
import { chatRouter } from './routes/chat';
import { askRouter } from './routes/ask';
import { attachWsHub } from './ws/hub';
import { startDemoSimulator } from './services/simulator';

const app = express();

app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(express.json());

app.use('/api', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/matches', matchesRouter);
app.use('/api/matches', predictionsRouter);
app.use('/api/matches', chatRouter);
app.use('/api/matches', askRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = http.createServer(app);
attachWsHub(server);

async function bootstrap() {
  await initRedis();
  server.listen(env.PORT, () => {
    console.log(`Krikbuzz Live API listening on http://localhost:${env.PORT}`);
    startDemoSimulator(3000);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
