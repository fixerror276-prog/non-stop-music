import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './auth_routes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Mount Dual Auth System API routes
app.use('/api/v1/auth', authRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Non Stop Music Dual Auth Server', time: new Date().toISOString() });
});

if (process.env.NODE_ENV !== 'production' || process.argv[1] === __filename) {
  app.listen(PORT, () => {
    console.log(`[ESM Server] Non Stop Music running on http://localhost:${PORT}`);
  });
}

export default app;
