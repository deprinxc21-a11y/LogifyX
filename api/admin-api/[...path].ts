// Vercel-safe alias for nested Admin API paths. The shared dispatcher normalizes
// /api/admin-api/* back to /api/admin/* before matching and invoking handlers.
import handler from '../[...path].js';

export default handler;
