import handler from '../../server/api/numbers/check.js';
import { withFetchRequest } from '../../_dispatch.js';
export default withFetchRequest(handler);
