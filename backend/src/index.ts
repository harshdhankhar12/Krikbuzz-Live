import express from 'express';
import cors from 'cors';
import http from 'http';
import { env } from './config/env';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';

const app = express();

app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(express.json());

app.use('/api', healthRouter);
app.use('/api/auth', authRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = http.createServer(app);

server.listen(env.PORT, () => {
  console.log(`Krikbuzz Live API listening on http://localhost:${env.PORT}`);
});
