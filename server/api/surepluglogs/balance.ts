// Explicit Vercel function route for the SurePlugLogs balance endpoint.
// The shared handler derives the action from the request path and keeps admin auth + API-key proxying.
export { default } from './[action].js';
