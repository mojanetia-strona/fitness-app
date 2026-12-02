#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent

; Głośność Windows = głośność soundbara Samsung (1:1, w obie strony).
; Działa, gdy wyjściem dźwięku w Windows jest soundbar (HDMI).
; Zmiana w Windows (klawisze, suwak) ustawia soundbar, zmiana pilotem lub w aplikacji ustawia suwak w Windows.
; Po zalogowaniu od razu przełącza soundbar na HDMI w kolejności: wycisz, HDMI, głośność GLOSNOSC_START, odcisz (bez huku Spotify).
; Po wybudzeniu robi to dopiero, gdy ktoś ruszy myszką lub klawiaturą (samoczynne wybudzenia laptopa w tle nie zabierają soundbara).
; Wyłącza opóźnienie programów autostartu Windows (ok. 10 s), żeby skrypt ruszał zaraz po zalogowaniu.
; Przy wyłączaniu, wylogowaniu i usypianiu komputera ustawia soundbar na GLOSNOSC_PO, żeby muzyka później nie ruszyła głośno.
; Każde przełączenie zapisuje do soundbar.log obok skryptu.

; ===== USTAWIENIA =====
NAZWA_WYJSCIA := "i)Soundbar|HDMI-RX" ; nazwa wyjścia dźwięku soundbara w Windows (dowolna z tych)
CO_ILE_MS := 400           ; jak często sprawdzać głośność (ms)
GLOSNOSC_START := 40       ; głośność po zalogowaniu / wybudzeniu komputera (Windows i soundbar)
GLOSNOSC_PO := 10          ; głośność soundbara przy wyłączaniu / usypianiu komputera (żeby Spotify nie ruszyło głośno)
; ======================

CoordMode("ToolTip", "Screen")
A_IconTip := "Głośność soundbara 1:1"

INI := A_ScriptDir "\soundbar.ini"
global sbIP := IniRead(INI, "soundbar", "ip", "")
global sbToken := ""
global lastW := -1
global lastS := -1
global aktywny := false
global bledy := 0
global ostatnieSzukanie := 0
global volSupported := true
global blokada := false
global czekaNaRuch := false
global PLIK_LOG := A_ScriptDir "\soundbar.log"

SetTimer(Init, -200)
OnMessage(0x218, ZmianaZasilania)   ; WM_POWERBROADCAST: usypianie / wybudzenie komputera
OnExit(PrzyWyjsciu)

PrzyWyjsciu(powod, *) {
    if (powod = "Shutdown" || powod = "Logoff")
        NaCicho(powod = "Shutdown" ? "wylaczanie" : "wylogowanie")
}

; Soundbar na GLOSNOSC_PO (gdy komputer kończy pracę). Gdy soundbar śpi, nic nie robi.
NaCicho(skad) {
    global blokada, lastS
    blokada := true
    try {
        UstawGlosnosc(GLOSNOSC_PO)
        lastS := GLOSNOSC_PO
        Zapisz(skad ": soundbar glosnosc " GLOSNOSC_PO)
    } catch {
        Zapisz(skad ": soundbar nie odpowiada (pewnie spi)")
    }
    blokada := false
}

ZmianaZasilania(wParam, *) {
    global czekaNaRuch
    if (wParam = 4) {               ; PBT_APMSUSPEND: usypianie
        czekaNaRuch := false
        SetTimer(SprawdzRuch, 0)
        NaCicho("usypianie")
    } else if (wParam = 7 || wParam = 18) {  ; wybudzenie (przez użytkownika albo samoczynne)
        Zapisz("wybudzenie (" wParam "), czekam na ruch myszki/klawiatury")
        CzekajNaRuch()
    }
}

; HDMI dopiero po prawdziwym ruchu myszki lub klawiatury.
CzekajNaRuch() {
    global czekaNaRuch
    czekaNaRuch := true
    SetTimer(SprawdzRuch, 1000)
}

SprawdzRuch() {
    global czekaNaRuch
    if !czekaNaRuch {
        SetTimer(SprawdzRuch, 0)
        return
    }
    if (A_TimeIdle < 3000) {
        czekaNaRuch := false
        SetTimer(SprawdzRuch, 0)
        Zapisz("ruch uzytkownika, przelaczam na HDMI")
        NaHDMI()
    }
}

Zapisz(tekst) {
    try {
        if (FileExist(PLIK_LOG) && FileGetSize(PLIK_LOG) > 200000)
            FileDelete(PLIK_LOG)
        FileAppend(FormatTime(, "yyyy-MM-dd HH:mm:ss") " " tekst "`n", PLIK_LOG, "UTF-8")
    }
}

; Soundbar na wejście HDMI (komputer): wycisz, HDMI, głośność, odcisz.
; Gdy soundbar jest w czuwaniu (port zamknięty), po prostu nic nie robi.
NaHDMI() {
    global lastW, lastS, aktywny, blokada
    loop 6 {
        wyciszony := false
        try {
            blokada := true
            try {
                Call("muteControl", '"mute":true')   ; najpierw cisza, żeby Spotify nie huknęło
                wyciszony := true
            }
            Call("inputSelectControl", '"inputSource":"HDMI_IN1"')
            UstawGlosnosc(GLOSNOSC_START)
            try SoundSetVolume(GLOSNOSC_START)
            lastW := GLOSNOSC_START
            lastS := GLOSNOSC_START
            if wyciszony
                Odcisz()
            aktywny := CzySoundbar()
            blokada := false
            Pokaz("Soundbar: HDMI (komputer), glosnosc " GLOSNOSC_START, 2000)
            Zapisz("HDMI ustawione, glosnosc " GLOSNOSC_START)
            return
        }
        if wyciszony
            Odcisz()
        blokada := false
        Sleep(5000)
    }
}

Odcisz() {
    loop 3 {
        try {
            Call("muteControl", '"mute":false')
            return
        }
        Sleep(500)
    }
    Zapisz("nie udalo sie odciszyc soundbara")
}

; Programy z autostartu Windows ruszają z ok. 10 s opóźnieniem; wyłączamy je (tylko dla tego użytkownika).
BezOpoznieniaAutostartu() {
    klucz := "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize"
    try {
        if (RegRead(klucz, "StartupDelayInMSec", -1) != 0)
            RegWrite(0, "REG_DWORD", klucz, "StartupDelayInMSec")
    }
}

Init() {
    global sbIP, ostatnieSzukanie
    if (sbIP = "" || !Token()) {
        ostatnieSzukanie := A_TickCount
        if Szukaj()
            Pokaz("Soundbar połączony: " sbIP, 2000)
        else
            Pokaz("Nie znalazłem soundbara. Sprawdź, czy jest w sieci i ma włączone sterowanie IP.", 6000)
    } else {
        Pokaz("Soundbar połączony: " sbIP, 2000)
    }
    SetTimer(Synchronizuj, CO_ILE_MS)
    Zapisz("start skryptu (zalogowanie), przelaczam na HDMI")
    NaHDMI()
    BezOpoznieniaAutostartu()
}

CzySoundbar() {
    try return RegExMatch(SoundGetName(), NAZWA_WYJSCIA) > 0
    return false
}

Synchronizuj() {
    global lastW, lastS, aktywny, bledy, ostatnieSzukanie
    static zajety := false
    if (zajety || blokada)
        return
    zajety := true
    try {
        if !CzySoundbar() {
            aktywny := false
        } else {
            w := Round(SoundGetVolume())
            if !aktywny {
                ; soundbar właśnie stał się wyjściem: Windows przejmuje jego głośność
                s := PobierzGlosnosc()
                SoundSetVolume(s)
                lastW := s
                lastS := s
                aktywny := true
            } else if (w != lastW) {
                ; zmiana w Windows -> soundbar
                UstawGlosnosc(w)
                lastW := w
                lastS := w
            } else {
                ; zmiana pilotem / w aplikacji -> Windows
                s := PobierzGlosnosc()
                if (s != lastS) {
                    SoundSetVolume(s)
                    lastW := s
                    lastS := s
                }
            }
        }
        bledy := 0
    } catch {
        bledy += 1
        aktywny := false
        if (bledy >= 5 && A_TickCount - ostatnieSzukanie > 600000) {
            ostatnieSzukanie := A_TickCount
            Szukaj()
        }
    }
    zajety := false
}

UstawGlosnosc(cel) {
    global volSupported
    cel := Max(0, Min(100, cel))
    if volSupported {
        try {
            Call("volumeControl", '"volume":' cel)
            return
        } catch Error as e {
            if (e.Message != "nieobslugiwane")
                throw e
            volSupported := false
        }
    }
    ; zapas dla modeli bez volumeControl: krokowo pilotem
    teraz := PobierzGlosnosc()
    loop Min(Abs(cel - teraz), 30)
        Call("remoteKeyControl", '"remoteKey":"' (cel > teraz ? "VOL_UP" : "VOL_DOWN") '"')
}

PobierzGlosnosc() {
    txt := Call("getVolume")
    if RegExMatch(txt, '"volume"\s*:\s*"?(\d+)', &m)
        return Integer(m[1])
    throw Error("brak glosnosci")
}

Pokaz(tekst, ms := 1500) {
    ToolTip(tekst, A_ScreenWidth // 2 - 80, A_ScreenHeight - 160)
    SetTimer(() => ToolTip(), -ms)
}

Post(ip, body, timeout := 1500) {
    req := ComObject("WinHttp.WinHttpRequest.5.1")
    req.Open("POST", "https://" ip ":1516/", false)
    req.Option[4] := 0x3300   ; soundbar ma własny certyfikat, ignorujemy błędy certyfikatu
    req.SetTimeouts(timeout, timeout, timeout, timeout)
    req.SetRequestHeader("Content-Type", "application/json")
    req.SetRequestHeader("Accept", "application/json")   ; bez tego soundbar odpowiada błędem 400
    req.Send(body)
    return req.ResponseText
}

Token() {
    global sbToken
    static ostatni := 0
    if (sbIP = "")
        return false
    ; soundbar wydaje klucz najwyżej co ok. 4 s
    odstep := 4200 - (A_TickCount - ostatni)
    if (ostatni && odstep > 0)
        Sleep(odstep)
    ostatni := A_TickCount
    try {
        txt := Post(sbIP, '{"jsonrpc":"2.0","method":"createAccessToken","id":1}')
        if RegExMatch(txt, '"AccessToken"\s*:\s*"([^"]+)"', &m) {
            sbToken := m[1]
            return true
        }
    }
    sbToken := ""
    return false
}

Call(method, params := "") {
    global sbToken
    loop 2 {
        if (sbToken = "" && !Token())
            break
        p := '"AccessToken":"' sbToken '"' (params != "" ? "," params : "")
        body := '{"jsonrpc":"2.0","method":"' method '","id":1,"params":{' p '}}'
        try {
            txt := Post(sbIP, body)
        } catch {
            txt := ""
        }
        if InStr(txt, '"result"')
            return txt
        if InStr(txt, "Method not found")
            throw Error("nieobslugiwane")
        sbToken := ""   ; klucz przejęty przez inne urządzenie: pobierz nowy i spróbuj ponownie
    }
    throw Error("brak polaczenia")
}

Szukaj() {
    global sbIP, sbToken
    body := '{"jsonrpc":"2.0","method":"createAccessToken","id":1}'
    zapytania := Map()
    for adres in SysGetIPAddresses() {
        if !RegExMatch(adres, "^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\.")
            continue
        baza := RegExReplace(adres, "\.\d+$", ".")
        loop 254 {
            ip := baza A_Index
            if (ip = adres)
                continue
            try {
                r := ComObject("WinHttp.WinHttpRequest.5.1")
                r.Open("POST", "https://" ip ":1516/", true)
                r.Option[4] := 0x3300
                r.SetTimeouts(1500, 1500, 1500, 1500)
                r.SetRequestHeader("Content-Type", "application/json")
                r.SetRequestHeader("Accept", "application/json")
                r.Send(body)
                zapytania[ip] := r
            }
        }
    }
    koniec := A_TickCount + 4000
    while (zapytania.Count && A_TickCount < koniec) {
        for ip, r in zapytania.Clone() {
            try {
                if r.WaitForResponse(0) {
                    zapytania.Delete(ip)
                    if RegExMatch(r.ResponseText, '"AccessToken"\s*:\s*"([^"]+)"', &m) {
                        sbIP := ip
                        sbToken := m[1]
                        IniWrite(ip, INI, "soundbar", "ip")
                        return true
                    }
                }
            } catch {
                zapytania.Delete(ip)
            }
        }
        Sleep(50)
    }
    return false
}
