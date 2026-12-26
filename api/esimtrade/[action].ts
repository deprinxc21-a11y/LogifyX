// Explicit Vercel route entry for eSIMTrade endpoints.
// Delegate to the shared dispatcher so nested eSIM routes use the same handlers.
import handler from '../[...path].js';

export default handler;
