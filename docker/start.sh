#!/bin/sh

set -ex

echo "Deploying prisma migrations"

prisma migrate deploy --schema ./prisma/schema.prisma

echo "Starting web server"

# TheBox fork: Docker sets HOSTNAME to the container id, and Next would listen only on that, so
# its own calls to localhost (NEXTAUTH_URL_INTERNAL) fail and the sign-in page is empty.
HOSTNAME=0.0.0.0 node server.js

