import express, { Application, Request, Response, NextFunction } from 'express';
import * as path from 'path';
import * as dotenv from 'dotenv';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './utils/swagger';
import { router } from './routes';
import { closeDatabase, getClient, initializeDatabase, runMigrations } from './db';

// Load environment variables
dotenv.config();

const app: Application = express();
const PORT = process.env['PORT'] || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Swagger documentation
app.use('/api-docs', swaggerUi.serve);
app.get('/api-docs', swaggerUi.setup(swaggerSpec, {
  swaggerOptions: {
    persistAuthorization: true,
  },
}));

// API routes
app.use('/api', router);
app.use('/api/v1', router);

// Serve static files from Angular app in production
app.use(express.static(path.join(__dirname, '../../dist/client/browser')));

// All other routes should redirect to the Angular app
// Note: In production, consider adding rate limiting middleware to prevent abuse
app.get('*', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '../../dist/client/browser/index.html'));
});

// Error handling middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);

  if (err.message === 'Invalid credentials') {
    res.status(401).json({
      success: false,
      message: 'Invalid credentials',
    });
    return;
  }

  res.status(500).json({ 
    success: false,
    message: 'Something went wrong!',
    error: process.env['NODE_ENV'] === 'development' ? err.message : undefined
  });
});

let server: ReturnType<typeof app.listen>;

async function bootstrap(): Promise<void> {
  try {
    await initializeDatabase();

    const client = await getClient();
    try {
      await runMigrations(client);
    } finally {
      client.release();
    }

    server = app.listen(PORT, () => {
      console.log(`Server is running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to bootstrap application:', error);
    await closeDatabase();
    process.exit(1);
  }
}

void bootstrap();

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down gracefully...');
  await closeDatabase();

  if (server) {
    server.close(() => {
      console.log('Server closed');
      process.exit(0);
    });
    return;
  }

  process.exit(0);
});

export default app;
