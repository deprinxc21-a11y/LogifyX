// Explicit Vercel route entry for nested Admin API endpoints.
// Delegate to the shared dispatcher so all Admin routes use the same auth and handlers.
import handler from '../[...path].js';

export default handler;
