# What the rehearsal (`bun run test:server`) needs around the pretend server: qemu to run it, and tools to visit it.
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends qemu-system-x86 qemu-utils genisoimage openssh-client sshpass openssl curl ca-certificates python3 && rm -rf /var/lib/apt/lists/*
# A volume mounted here for the first time gets this owner.
RUN install -d -o 1000 -g 1000 /cache /work /files
