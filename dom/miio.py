# Lokalny protokół Xiaomi (miIO, UDP 54321), MIoT get/set_properties.
import socket, struct, time, json
try:
    import cryptolib
except ImportError:
    import ucryptolib as cryptolib
import hashlib
import binascii

def _mid_load(name):
    try:
        with open('miio_mid.json') as f:
            return int(json.load(f).get(name, 0))
    except Exception:
        return 0


def _mid_save(name, mid):
    try:
        try:
            with open('miio_mid.json') as f:
                d = json.load(f)
        except Exception:
            d = {}
        d[name] = mid
        with open('miio_mid.json', 'w') as f:
            json.dump(d, f)
    except Exception:
        pass


def _md5(b):
    return hashlib.md5(b).digest()

def _pad(b):
    n = 16 - len(b) % 16
    return b + bytes([n]) * n

def _unpad(b):
    if not b:
        return b
    n = b[-1]
    return b[:-n] if 0 < n <= 16 else b


class Device:
    def __init__(self, ip, token_hex, name=''):
        self.ip = ip
        self.name = name
        self.token = binascii.unhexlify(token_hex)
        self.key = _md5(self.token)
        self.iv = _md5(self.key + self.token)
        self.did = None
        self.stamp = 0
        self.stamp_at = 0
        self.mid = 0
        self.bump = 0
        self.mid_saved = 0
        self.bump_saved = 0
        self.fail = 0
        self.find_did = None  # ID urządzenia z config.json („did”): pozwala znaleźć je po zmianie IP
        self.find_at = 0
        self.moved = None

    def _sock(self, timeout=2):
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(timeout)
        return s

    def _hello(self):
        s = self._sock()
        try:
            s.sendto(b'\x21\x31\x00\x20' + b'\xff' * 28, (self.ip, 54321))
            d = s.recv(1024)
        except OSError:
            s.close()
            d = self._find()  # 30.11: urządzenie bez stałego IP (router ma komplet rezerwacji): szukamy go po ID
            if d is None:
                raise
        finally:
            try:
                s.close()
            except Exception:
                pass
        self.did = struct.unpack('>I', d[8:12])[0]
        self.stamp = struct.unpack('>I', d[12:16])[0]
        self.stamp_at = time.time()

    def _find(self):
        # rozgłoszenie hello w całej sieci, odpowiedź z naszym ID urządzenia = nowy adres IP
        if not self.find_did or time.time() - self.find_at < 300:
            return None
        self.find_at = time.time()
        s = self._sock(1)
        try:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            s.sendto(b'\x21\x31\x00\x20' + b'\xff' * 28, ('255.255.255.255', 54321))
            end = time.time() + 3
            while time.time() < end:
                try:
                    d, addr = s.recvfrom(1024)
                except OSError:
                    continue
                if len(d) >= 16 and struct.unpack('>I', d[8:12])[0] == self.find_did:
                    if addr[0] != self.ip:
                        self.moved = (self.ip, addr[0])
                        self.ip = addr[0]
                    return d
        except Exception:
            pass
        finally:
            s.close()
        return None

    def send(self, method, params):
        if self.did is None or time.time() - self.stamp_at > 120:
            self._hello()
        # 29.11: id wiadomości rośnie także między restartami płytki (sekundy od 2023 x 10). Qingping ignoruje
        # zapytania z id mniejszym niż ostatnio widziane, więc po restarcie płytki milkł, dopóki sam nie zrestartowano jego.
        # 02.12: czas uniksowy niezależnie od epoki MicroPythona (część buildów liczy od 2000 r., wtedy wyszłoby ujemnie
        # i id startowałoby od 1 po każdym restarcie); plus skok po dłuższej ciszy urządzenia (self.bump)
        unix = int(time.time()) + (946684800 if time.gmtime(0)[0] == 2000 else 0)
        if self.mid == 0:
            self.mid = _mid_load(self.name)  # 02.12: po restarcie płytki zaczynamy powyżej ostatnio wysłanego id
        self.mid = max(self.mid + 1, (unix - 1700000000) * 10 + self.bump)
        if self.mid - self.mid_saved > 20000 or self.bump != self.bump_saved:
            _mid_save(self.name, self.mid + 20000)
            self.mid_saved, self.bump_saved = self.mid, self.bump
        body = json.dumps({'id': self.mid, 'method': method, 'params': params}).encode()
        enc = cryptolib.aes(self.key, 2, self.iv).encrypt(_pad(body))
        stamp = self.stamp + int(time.time() - self.stamp_at) + 1
        head = struct.pack('>HHIII', 0x2131, 32 + len(enc), 0, self.did, stamp)
        chk = _md5(head + self.token + enc)
        s = self._sock()
        try:
            s.sendto(head + chk + enc, (self.ip, 54321))
            d = s.recv(4096)
        finally:
            s.close()
        raw = cryptolib.aes(self.key, 2, self.iv).decrypt(d[32:])
        raw = _unpad(raw).rstrip(b'\x00')
        r = json.loads(raw)
        if 'error' in r:
            raise OSError('miio %s: %s' % (self.name, r['error']))
        return r.get('result')

    def call(self, method, params, tries=2):
        # 25.11: urządzenie, które właśnie 3 razy nie odpowiedziało, przez 2 min pomijamy od razu
        # (zamiast czekać za każdym razem kilkanaście sekund), potem znów próbujemy
        if self.fail >= 3 and time.time() - getattr(self, 'fail_at', 0) < 120:
            raise OSError('miio %s: chwilowo pomijany (nie odpowiada)' % self.name)
        last = None
        for i in range(tries):
            try:
                r = self.send(method, params)
                self.fail = 0
                return r
            except Exception as e:
                last = e
                self.did = None
                time.sleep(0.5)
        self.fail += 1
        self.fail_at = time.time()
        if self.fail % 3 == 0:
            # 02.12: urządzenie milczy dłużej: przy następnej próbie nowe powitanie i id o wiele większe niż dotąd
            # (Qingping odrzuca id mniejsze od zapamiętanego; to zwykle odblokowuje go bez ręcznego resetu)
            self.bump += 50000
            self.did = None
        raise last

    def get(self, props):
        """props: lista (siid, piid). Zwraca listę wartości (None przy błędzie)."""
        did = str(self.did or 'x')
        res = self.call('get_properties', [{'did': did, 'siid': s, 'piid': p} for s, p in props])
        out = []
        for (s, p) in props:
            v = None
            for x in res or []:
                if x.get('siid') == s and x.get('piid') == p and x.get('code', 0) == 0:
                    v = x.get('value')
            out.append(v)
        return out

    def action(self, siid, aiid, args=None):
        """Akcja MIoT (np. start sprzątania robota)."""
        did = str(self.did or 'x')
        res = self.call('action', {'did': did, 'siid': siid, 'aiid': aiid, 'in': args or []})
        if isinstance(res, dict) and res.get('code', 0) != 0:
            raise OSError('action %s %d.%d: %s' % (self.name, siid, aiid, res))
        return res

    def set(self, siid, piid, value):
        did = str(self.did or 'x')
        res = self.call('set_properties', [{'did': did, 'siid': siid, 'piid': piid, 'value': value}])
        ok = bool(res) and res[0].get('code', -1) == 0
        if not ok:
            raise OSError('set %s %d.%d: %s' % (self.name, siid, piid, res))
        return True
