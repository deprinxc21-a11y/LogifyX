import handler from '../../server/api/numbers/purchase.js';
import { withFetchRequest } from '../../_dispatch.js';
export default withFetchRequest(handler);
