"""A port scan of the pretend server from outside: a TCP SYN to every port, over its second network card.
It talks raw ethernet to qemu through a UDP socket, so it needs no rights. Prints what answered."""
import json, socket, struct, time

ME_MAC, ME_IP = bytes.fromhex("020000000001"), socket.inet_aton("192.168.77.1")
THEM_IP = socket.inet_aton("192.168.77.2")
line = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
line.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 8 * 1024 * 1024)
line.bind(("127.0.0.1", 7002))
line.settimeout(0)
QEMU = ("127.0.0.1", 7001)


def checksum(data):
    total = sum(struct.unpack(f"!{len(data) // 2}H", data + b"\0" * (len(data) % 2)))
    while total >> 16:
        total = (total & 0xFFFF) + (total >> 16)
    return ~total & 0xFFFF


def arp(operation, to_mac, to_ip):
    body = struct.pack("!HHBBH6s4s6s4s", 1, 0x0800, 6, 4, operation, ME_MAC, ME_IP, to_mac, to_ip)
    line.sendto((b"\xff" * 6 if operation == 1 else to_mac) + ME_MAC + b"\x08\x06" + body, QEMU)


def syn(mac, port):
    tcp = struct.pack("!HHIIBBHHH", 40000 + port % 20000, port, 1, 0, 5 << 4, 0x02, 64240, 0, 0)
    pseudo = ME_IP + THEM_IP + struct.pack("!BBH", 0, 6, len(tcp))
    tcp = tcp[:16] + struct.pack("!H", checksum(pseudo + tcp)) + tcp[18:]
    ip = struct.pack("!BBHHHBBH4s4s", 0x45, 0, 20 + len(tcp), port, 0x4000, 64, 6, 0, ME_IP, THEM_IP)
    ip = ip[:10] + struct.pack("!H", checksum(ip)) + ip[12:]
    line.sendto(mac + ME_MAC + b"\x08\x00" + ip + tcp, QEMU)


their_mac, opened, closed = None, set(), set()


def read(seconds):
    global their_mac
    end = time.monotonic() + seconds
    while True:
        try:
            frame = line.recv(2048)
        except BlockingIOError:
            if time.monotonic() >= end:
                return
            time.sleep(0.002)
            continue
        kind = frame[12:14]
        if kind == b"\x08\x06":
            operation, mac, ip = struct.unpack("!H6s4s", frame[20:32])
            if ip == THEM_IP:
                their_mac = mac
                if operation == 1:
                    arp(2, mac, ip)
        elif kind == b"\x08\x00" and frame[23] == 6 and frame[26:30] == THEM_IP:
            at = 14 + (frame[14] & 0x0F) * 4
            port, flags = struct.unpack("!H", frame[at : at + 2])[0], frame[at + 13]
            if flags & 0x12 == 0x12:
                opened.add(port)
            elif flags & 0x04:
                closed.add(port)


for _ in range(50):
    arp(1, b"\0" * 6, THEM_IP)
    read(0.2)
    if their_mac:
        break
if not their_mac:
    raise SystemExit("The server didn't answer on the scan's network card.")
# Twice, so a packet that got lost doesn't hide an open port.
for _ in range(2):
    for port in range(1, 65536):
        if port in opened or port in closed:
            continue
        syn(their_mac, port)
        if port % 128 == 0:
            read(0.004)
    read(2)
print(json.dumps({"open": sorted(opened), "closed": len(closed), "firstClosed": sorted(closed)[:5]}))
