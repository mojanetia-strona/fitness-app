# Start płytki: Wi-Fi, czas, aktualizacja programu z GitHuba, uruchomienie app.py.
import time, json, machine, network, gc

RAW = 'https://raw.githubusercontent.com/mojanetia-strona/fitness-app/main/dom/'


def NOCACHE():
    # 29.11: parametr omija serwery pośrednie GitHuba (potrafiły kilka minut podawać starą wersję)
    return '?t=%d' % time.time()
FILES = ('miio.mpy', 'app.mpy', 'main.py', 'ucho.py', 'aroma.py')  # .mpy = skompilowane, mniej pamięci


def chip():
    import os
    try:
        return os.uname().machine
    except Exception:
        return ''


def is_aroma():
    # ESP32-C3 Super Mini przy dyfuzorach zapachowych (od 28.11.2026): tylko nadaje podczerwień
    return 'C3' in chip()


def is_ucho():
    # zapasowe ESP32 (nie S3, nie C3) pracuje tylko jako ucho w łazience; główną płytką jest ESP32-S3
    m = chip()
    return bool(m) and 'S3' not in m and 'C3' not in m


def get_file(name):
    try:
        open(name).close()
        return
    except OSError:
        pass
    try:
        import requests
    except ImportError:
        import urequests as requests
    r = requests.get(RAW + name + NOCACHE())
    if r.status_code == 200:
        with open(name, 'w') as o:
            o.write(r.text)
    r.close()


def wifi(cfg):
    w = network.WLAN(network.STA_IF)
    w.active(True)
    if is_aroma():
        try:
            w.config(txpower=8.5)  # C3 Super Mini: antena przy pełnej mocy gubi Wi-Fi (znana wada), niższa moc pomaga
        except Exception as e:
            print('txpower', e)
    if not w.isconnected():
        w.connect(cfg['wifi_ssid'], cfg['wifi_pass'])
        for i in range(40):
            if w.isconnected():
                break
            time.sleep(0.5)
    if w.isconnected():
        try:
            network.ipconfig(dns='8.8.8.8')  # DNS routera bywa zawodny dla Google
        except Exception:
            try:
                ip, mask, gw, dns = w.ifconfig()
                w.ifconfig((ip, mask, gw, '8.8.8.8'))
            except Exception:
                pass
    print('wifi', w.isconnected(), w.ifconfig()[0] if w.isconnected() else '')
    return w.isconnected()


def set_time():
    import ntptime
    for i in range(5):
        try:
            ntptime.settime()
            return True
        except Exception:
            time.sleep(2)
    return False


def update():
    try:
        import requests
    except ImportError:
        import urequests as requests
    try:
        local = open('version.txt').read().strip()
    except OSError:
        local = ''
    try:
        gc.collect()
        r = requests.get(RAW + 'version.txt' + NOCACHE())
        remote = r.text.strip() if r.status_code == 200 else ''
        r.close()
        def ver(s):
            try:
                return tuple(int(x) for x in s.split('.'))
            except Exception:
                return (0,)
        if not remote or ver(remote) <= ver(local):
            return  # tylko nowsza wersja (raw GitHub bywa chwilę opóźniony)
        print('aktualizacja', local, '->', remote)
        files = ('main.py', 'aroma.py') if is_aroma() else FILES  # płytka dyfuzora: tylko swoje pliki
        for f in files:
            gc.collect()
            r = requests.get(RAW + f + NOCACHE())
            if r.status_code != 200:
                r.close()
                return
            with open(f + '.new', 'wb') as o:
                while True:
                    b = r.raw.read(1024)  # po kawałku: cały plik naraz nie mieści się w pamięci
                    if not b:
                        break
                    o.write(b)
            r.close()
        import os
        for f in files:
            os.rename(f + '.new', f)
        for f in ('app.py', 'miio.py'):
            try:
                os.remove(f)  # stare źródła miałyby pierwszeństwo przed .mpy
            except OSError:
                pass
        with open('version.txt', 'w') as o:
            o.write(remote)
        machine.reset()
    except Exception as e:
        print('update err', e)


def main():
    try:
        with open('config.json') as f:
            cfg = json.load(f)
    except Exception as e:
        print('brak config.json', e)
        return
    if not cfg.get('wifi_pass'):
        print('uzupelnij config.json')
        return
    # Bluetooth MUSI wystartować przed Wi-Fi i HTTPS, inaczej brakuje mu pamięci (płytka dyfuzora go nie używa)
    try:
        if is_aroma():
            raise Exception('bez BLE')
        import bluetooth
        bluetooth.BLE().active(True)
    except Exception as e:
        print('ble init', e)
    wd = None
    if is_aroma():
        try:
            wd = machine.WDT(timeout=300000)  # zawieszone pobieranie przy starcie: po 5 min restart zamiast wiszenia
        except Exception:
            pass
    if not wifi(cfg):
        time.sleep(30)
        machine.reset()
    set_time()
    if cfg.get('auto_update', True):
        update()
    if is_aroma():
        get_file('aroma.py')
        import aroma
        aroma.run(wd)
        return
    if is_ucho():
        get_file('ucho.py')
        import ucho
        ucho.run()
        return
    import app
    app.run()


try:
    main()
except KeyboardInterrupt:
    print('zatrzymane')
except Exception as e:
    print('blad startu', e)
    time.sleep(60)
    machine.reset()
