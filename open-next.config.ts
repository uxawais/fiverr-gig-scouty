import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default {
  ...defineCloudflareConfig(),
  // OpenNext needs the inner Next.js build, even under Workers Builds.
  buildCommand: 'npm run build:next',
};
