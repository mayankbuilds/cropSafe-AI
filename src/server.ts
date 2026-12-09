import { createApp } from './app.js';
import { SERVER_DEFAULTS } from './domain/constants.js';

const port = Number(process.env.PORT ?? SERVER_DEFAULTS.PORT);
const app = createApp();

app.listen(port, '0.0.0.0', () => {
  console.log(`CropSafe AI listening on http://0.0.0.0:${port}`);
});
