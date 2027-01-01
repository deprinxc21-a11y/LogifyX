// Explicit Vercel function entrypoint for the SurePlugLogs number catalogue.
// The shared dispatcher remains available for other API routes.
import handler from '../../server/api/numbers/catalogue.js';

export default handler;
