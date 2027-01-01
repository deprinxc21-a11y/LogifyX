// Reuse the shared API dispatcher so this explicit Vercel route follows
// the same compiled dependency graph as the rest of the marketplace API.
import handler from '../[...path].js';

export default handler;
