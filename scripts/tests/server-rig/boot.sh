# The pretend server: Ubuntu's image in a small virtual machine. $1: its host name, $2: Ubuntu's version.
set -euo pipefail
cd /work
cat >user-data <<USER
#cloud-config
disable_root: false
ssh_pwauth: true
users:
  - name: root
    ssh_authorized_keys: ["$(cat /files/id.pub)"]
  - name: guest
    lock_passwd: false
    shell: /bin/bash
chpasswd:
  expire: false
  users:
    - {name: root, password: rehearsal-password, type: text}
    - {name: guest, password: rehearsal-password, type: text}
write_files:
  # Some hosting companies let root in with a password.
  - path: /etc/ssh/sshd_config.d/40-host.conf
    content: "PermitRootLogin yes\n"
ca_certs:
  trusted:
    - |
$(sed 's/^/      /' /files/public-ca.pem)
runcmd:
  - [systemctl, reload, ssh]
USER
printf 'instance-id: %s\nlocal-hostname: %s\n' "$1" "$1" >meta-data
# Two network cards: one to the world, and one that only the port scan uses.
cat >network-config <<'NET'
version: 2
ethernets:
  public:
    match: {macaddress: "52:54:00:12:34:01"}
    dhcp4: true
  scan:
    match: {macaddress: "52:54:00:12:34:02"}
    addresses: [192.168.77.2/24]
NET
genisoimage -quiet -output seed.iso -volid cidata -joliet -rock user-data meta-data network-config
# Writes go to a new file over the downloaded image, so every run starts fresh.
qemu-img create -q -f qcow2 -b "/cache/ubuntu-$2-server-cloudimg-amd64.img" -F qcow2 disk.qcow2 40G
exec qemu-system-x86_64 -enable-kvm -cpu host -smp 2 -m 2048 -display none -serial file:console.log \
  -drive file=disk.qcow2,if=virtio,discard=unmap -drive file=seed.iso,if=virtio,format=raw,readonly=on \
  -netdev user,id=world,hostfwd=tcp::22-:22,hostfwd=tcp::80-:80,hostfwd=tcp::443-:443 -device virtio-net-pci,netdev=world,mac=52:54:00:12:34:01 \
  -netdev dgram,id=scan,local.type=inet,local.host=127.0.0.1,local.port=7001,remote.type=inet,remote.host=127.0.0.1,remote.port=7002 -device virtio-net-pci,netdev=scan,mac=52:54:00:12:34:02
