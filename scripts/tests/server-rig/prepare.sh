# Run once per rehearsal, in the tools container: Ubuntu's image (kept between runs), certificates and an SSH key.
# $1: Ubuntu's version, $2: its code name.
set -euo pipefail
cd /cache
base=https://cloud-images.ubuntu.com/releases/$2/release
name=ubuntu-$1-server-cloudimg-amd64.img
if [[ -f $name ]] && sha256sum --check --quiet --status $name.sha256; then
  echo "Ubuntu's image is here already, and matches the checksum it came with."
else
  curl -sSf --retry 3 $base/SHA256SUMS | grep " \*$name\$" >$name.sha256
  curl -sSf --retry 3 -o $name.part $base/$name
  mv $name.part $name
  sha256sum --check $name.sha256
fi

cd /files
# An authority: $1 file name, $2 its name.
authority() {
  openssl req -x509 -newkey rsa:2048 -nodes -keyout "$1.key" -out "$1.pem" -days 365 -subj "/CN=$2" \
    -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign 2>/dev/null
}
# A certificate: $1 file name, $2 authority, $3 name, $4 other names, $5 use.
certificate() {
  openssl req -newkey rsa:2048 -nodes -keyout "$1.key" -out "$1.csr" -subj "/CN=$3" 2>/dev/null
  printf 'subjectAltName=%s\nextendedKeyUsage=%s\nbasicConstraints=CA:FALSE\n' "$4" "$5" >"$1.ext"
  openssl x509 -req -in "$1.csr" -CA "$2.pem" -CAkey "$2.key" -CAcreateserial -days 365 -out "$1.pem" -extfile "$1.ext" 2>/dev/null
}
# Stands in for the public authorities that browsers trust.
authority public-ca "Rehearsal public CA"
certificate edge public-ca learn.patria.test "DNS:learn.patria.test,DNS:*.learn.patria.test,DNS:practice.patria.test,DNS:outside.patria.test" serverAuth
# Stands in for Cloudflare's "Origin Server" certificate, which the server shows to Cloudflare.
authority origin-ca "Rehearsal origin CA"
certificate site origin-ca learn.patria.test "DNS:learn.patria.test,DNS:*.learn.patria.test" serverAuth
# Stands in for Cloudflare's shared client certificate, "Authenticated Origin Pulls".
authority pull-ca "Rehearsal origin pull CA"
certificate pull pull-ca cloudflare "DNS:cloudflare" clientAuth
chmod 644 ./*.pem ./*.key
ssh-keygen -q -t ed25519 -N '' -C rehearsal -f id
