/** Allowed browser origins (REST CORS + WebSocket CORS). Read lazily so the .env file is already loaded. */
export const allowedOrigins = () => (process.env.FRONTEND_ORIGIN ? process.env.FRONTEND_ORIGIN.split(',').map((o) => o.trim()) : ['http://localhost:3000']);
