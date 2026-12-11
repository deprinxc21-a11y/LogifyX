// Route through the shared adapter so Vercel Node requests become Fetch Requests.
import handler from '../../../[...path].js';
export default handler;
