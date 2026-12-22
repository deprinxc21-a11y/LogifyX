// Explicit Vercel dynamic route for admin-only SurePlugLogs read operations.
// Use a stable module filename so the server API build emits a resolvable JS file.
import handler from '../../../server/api/surepluglogs/action.js';

export default handler;
