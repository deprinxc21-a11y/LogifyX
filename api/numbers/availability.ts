import handler from '../../server/api/numbers/availability.js';
import { withFetchRequest } from '../../_dispatch.js';
export default withFetchRequest(handler);
