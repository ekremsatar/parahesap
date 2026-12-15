const RATES = {
    USD: 51.20,
    EUR: 55.10,
    GBP: 66.00,
    ALTIN: 6100.0,
    CEYREK: 9950.0,
    source: "Gösterge Kur"
};

function fmtTL(val) {
    return new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val) + " TL";
}

function toggleDarkMode() {
    document.body.classList.toggle("dark");
    localStorage.setItem("ph_dark", document.body.classList.contains("dark") ? "1" : "0");
}

function initTheme() {
    if (localStorage.getItem("ph_dark") === "1") {
        document.body.classList.add("dark");
    }
}

function updateTickerUI() {
    const map = {
        "t-usd": RATES.USD.toFixed(2) + " TL",
        "t-eur": RATES.EUR.toFixed(2) + " TL",
        "t-gbp": RATES.GBP.toFixed(2) + " TL",
        "t-gold": fmtTL(RATES.ALTIN),
        "t-ceyrek": fmtTL(RATES.CEYREK),
        "t-status": RATES.source,
        "m-usd": RATES.USD.toFixed(2) + " TL",
        "m-eur": RATES.EUR.toFixed(2) + " TL",
        "m-gbp": RATES.GBP.toFixed(2) + " TL",
        "m-gold": fmtTL(RATES.ALTIN),
        "m-ceyrek": fmtTL(RATES.CEYREK)
    };
    Object.keys(map).forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = map[id];
    });

    const zGram = document.getElementById("z-gram-fiyat");
    if (zGram && !zGram.dataset.userEdited) {
        zGram.value = Math.round(RATES.ALTIN);
    }
}

async function fetchWithTimeout(url, ms = 4500) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error("HTTP " + res.status);
        return await res.json();
    } catch (e) {
        clearTimeout(timer);
        throw e;
    }
}

async function fetchFallbackGold() {
    // Gold Fallback 1: gold-api.com
    try {
        const g1 = await fetchWithTimeout("https://api.gold-api.com/price/XAU");
        if (g1 && Number(g1.price) > 1000) {
            const gramTry = (Number(g1.price) * RATES.USD) / 31.1034768;
            RATES.ALTIN = gramTry;
            RATES.CEYREK = gramTry * 1.63;
            return true;
        }
    } catch (e) {}

    // Gold Fallback 2: Swissquote public feed
    try {
        const g2 = await fetchWithTimeout("https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD");
        if (Array.isArray(g2) && g2[0] && g2[0].spreadProfilePrices && g2[0].spreadProfilePrices[0]) {
            const onsUsd = Number(g2[0].spreadProfilePrices[0].bid);
            if (onsUsd > 1000) {
                const gramTry = (onsUsd * RATES.USD) / 31.1034768;
                RATES.ALTIN = gramTry;
                RATES.CEYREK = gramTry * 1.63;
                return true;
            }
        }
    } catch (e) {}

    return false;
}

async function fetchLiveRates() {
    let gotFx = false;
    let gotGold = false;

    // 1. Primary: Fawazahmed0 Currency API (FX + XAU)
    try {
        const data = await fetchWithTimeout("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json");
        if (data && data.usd && data.usd.try) {
            const usdTry = Number(data.usd.try);
            RATES.USD = usdTry;
            if (data.usd.eur) RATES.EUR = usdTry / Number(data.usd.eur);
            if (data.usd.gbp) RATES.GBP = usdTry / Number(data.usd.gbp);
            gotFx = true;
            if (data.usd.xau && Number(data.usd.xau) > 0) {
                const onsUsd = 1 / Number(data.usd.xau);
                const gramTry = (onsUsd * usdTry) / 31.1034768;
                if (gramTry > 1000) {
                    RATES.ALTIN = gramTry;
                    RATES.CEYREK = gramTry * 1.63;
                    gotGold = true;
                }
            }
            RATES.source = "Canlı Piyasa API";
        }
    } catch (e) {}

    // 2. FX Fallback: open.er-api.com
    if (!gotFx) {
        try {
            const data = await fetchWithTimeout("https://open.er-api.com/v6/latest/USD");
            if (data && data.rates && data.rates.TRY) {
                const usdTry = Number(data.rates.TRY);
                RATES.USD = usdTry;
                if (data.rates.EUR) RATES.EUR = usdTry / Number(data.rates.EUR);
                if (data.rates.GBP) RATES.GBP = usdTry / Number(data.rates.GBP);
                gotFx = true;
                RATES.source = "Canlı Döviz API";
            }
        } catch (e) {}
    }

    // 3. FX Fallback: Frankfurter (ECB)
    if (!gotFx) {
        try {
            const data = await fetchWithTimeout("https://api.frankfurter.app/latest?from=USD&to=TRY,EUR,GBP");
            if (data && data.rates && data.rates.TRY) {
                const usdTry = Number(data.rates.TRY);
                RATES.USD = usdTry;
                if (data.rates.EUR) RATES.EUR = usdTry / Number(data.rates.EUR);
                if (data.rates.GBP) RATES.GBP = usdTry / Number(data.rates.GBP);
                gotFx = true;
                RATES.source = "ECB Referans API";
            }
        } catch (e) {}
    }

    // 4. If FX succeeded (or fallback) but Gold wasn't fetched yet, try Gold fallbacks
    if (!gotGold) {
        gotGold = await fetchFallbackGold();
        if (gotFx && gotGold) {
            RATES.source = "Canlı Piyasa API";
        }
    }

    if (!gotFx && !gotGold) {
        RATES.source = "Gösterge Kur";
    }

    updateTickerUI();
    if (typeof hesaplaCevirici === "function") hesaplaCevirici();
    if (typeof hesaplaZekat === "function" && document.getElementById("zekat-sonuc")) hesaplaZekat();
}

function hesaplaCevirici() {
    const miktarEl = document.getElementById("cev-miktar");
    const turEl = document.getElementById("cev-tur");
    const outEl = document.getElementById("res-cevirici-val");
    const subEl = document.getElementById("res-cevirici-sub");
    if (!miktarEl || !turEl || !outEl) return;

    const miktar = parseFloat(miktarEl.value) || 0;
    const tur = turEl.value;
    const birimFiyat = RATES[tur] || 0;
    outEl.textContent = fmtTL(miktar * birimFiyat);
    if (subEl) subEl.textContent = `Birim değer: ${fmtTL(birimFiyat)} (${RATES.source})`;
}

function hesaplaZekat() {
    const tl = parseFloat(document.getElementById("z-tl")?.value) || 0;
    const usd = parseFloat(document.getElementById("z-usd")?.value) || 0;
    const eur = parseFloat(document.getElementById("z-eur")?.value) || 0;
    const altinGr = parseFloat(document.getElementById("z-altin")?.value) || 0;
    const borc = parseFloat(document.getElementById("z-borc-tl")?.value) || 0;
    const gramFiyat = parseFloat(document.getElementById("z-gram-fiyat")?.value) || RATES.ALTIN;

    const toplamVarlik = tl + (usd * RATES.USD) + (eur * RATES.EUR) + (altinGr * gramFiyat);
    const netMatrah = Math.max(0, toplamVarlik - borc);
    const nisapEsigi = 80.18 * gramFiyat;
    const zekat = netMatrah >= nisapEsigi ? netMatrah * 0.025 : 0;

    const box = document.getElementById("zekat-sonuc");
    const resVal = document.getElementById("res-zekat");
    const resNet = document.getElementById("res-net");
    if (!box || !resVal || !resNet) return;

    resVal.textContent = fmtTL(zekat);
    if (netMatrah < nisapEsigi) {
        resNet.textContent = `Net Matrah: ${fmtTL(netMatrah)} — Nisap eşiği (${fmtTL(nisapEsigi)}) altında olduğu için zekat farz değildir.`;
    } else {
        resNet.textContent = `Net Matrah: ${fmtTL(netMatrah)} (Nisap eşiği: ${fmtTL(nisapEsigi)} aşıldı)`;
    }
}

function sifirlaZekat() {
    ["z-tl", "z-usd", "z-eur", "z-altin", "z-borc-tl"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "0";
    });
    hesaplaZekat();
}

function hesaplaNisapFitre() {
    const gramFiyat = parseFloat(document.getElementById("gram-fiyat")?.value) || RATES.ALTIN;
    const kisiSayisi = parseInt(document.getElementById("kisi-sayisi")?.value, 10) || 1;
    const fitreBirim = parseFloat(document.getElementById("fitre-birim")?.value) || 180;

    const nisapEl = document.getElementById("res-nisap-esik");
    const fitreEl = document.getElementById("res-toplam-fitre");
    if (nisapEl) nisapEl.textContent = fmtTL(80.18 * gramFiyat);
    if (fitreEl) fitreEl.textContent = fmtTL(kisiSayisi * fitreBirim);
}

function hesaplaKarPayi() {
    const anapara = parseFloat(document.getElementById("anapara")?.value) || 0;
    const oran = parseFloat(document.getElementById("oran")?.value) || 0;
    const gun = parseFloat(document.getElementById("vade-gun")?.value) || 30;
    const stopaj = parseFloat(document.getElementById("stopaj")?.value) || 10;

    const brut = (anapara * oran * gun) / 36500;
    const net = brut * (1 - stopaj / 100);

    const out = document.getElementById("res-net-kar");
    const sub = document.getElementById("res-kar-sub");
    if (out) out.textContent = fmtTL(net);
    if (sub) sub.textContent = `Brüt getiri: ${fmtTL(brut)} | Stopaj (%${stopaj}): ${fmtTL(brut - net)}`;
}

function hesaplaFinansman() {
    const tutar = parseFloat(document.getElementById("finansman-tutar")?.value) || 0;
    const vade = parseInt(document.getElementById("finansman-vade")?.value, 10) || 12;
    const aylikOran = (parseFloat(document.getElementById("finansman-oran")?.value) || 2.89) / 100;

    let taksit = 0;
    if (aylikOran > 0 && vade > 0) {
        const faktor = Math.pow(1 + aylikOran, vade);
        taksit = (tutar * aylikOran * faktor) / (faktor - 1);
    } else if (vade > 0) {
        taksit = tutar / vade;
    }

    const box = document.getElementById("finansman-sonuc");
    const out = document.getElementById("res-taksit");
    const sub = document.getElementById("res-finansman-sub");
    if (!box || !out) return;
    box.style.display = "block";
    out.textContent = fmtTL(taksit);
    if (sub) sub.textContent = `Toplam geri ödeme: ${fmtTL(taksit * vade)}`;
}

const TARIHSEL_KURLAR = {
    USD: { "2026": 51.20, "2025": 38.50, "2024": 32.80, "2023": 23.75, "2022": 16.56, "2021": 8.88, "2020": 7.01 },
    EUR: { "2026": 55.10, "2025": 41.20, "2024": 35.40, "2023": 25.70, "2022": 17.39, "2021": 10.48, "2020": 8.03 }
};

function hesaplaGecmisKur() {
    const miktar = parseFloat(document.getElementById("gecmis-miktar")?.value) || 0;
    const birim = document.getElementById("gecmis-birim")?.value || "USD";
    const yil = document.getElementById("kur-yil")?.value || "2025";
    const kur = (TARIHSEL_KURLAR[birim] && TARIHSEL_KURLAR[birim][yil]) || 0;

    const box = document.getElementById("gecmis-sonuc");
    const out = document.getElementById("res-gecmis-val");
    const sub = document.getElementById("res-gecmis-sub");
    if (!box || !out) return;
    box.style.display = "block";
    out.textContent = fmtTL(miktar * kur);
    if (sub) sub.textContent = `${yil} yılı ortalama gösterge ${birim} kuru: ${kur.toFixed(2)} TL`;
}

function sifirlaGecmisKur() {
    const m = document.getElementById("gecmis-miktar");
    if (m) m.value = "1000";
    const box = document.getElementById("gecmis-sonuc");
    if (box) box.style.display = "none";
}

function filtreleKartlar(inputId, containerId, itemSelector) {
    const q = (document.getElementById(inputId)?.value || "").toLowerCase().trim();
    const items = document.querySelectorAll(`#${containerId} ${itemSelector}`);
    items.forEach((el) => {
        el.style.display = el.textContent.toLowerCase().includes(q) ? "" : "none";
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    const zGram = document.getElementById("z-gram-fiyat");
    if (zGram) {
        zGram.addEventListener("input", () => { zGram.dataset.userEdited = "1"; });
    }
    updateTickerUI();
    if (typeof hesaplaCevirici === "function") hesaplaCevirici();
    if (typeof hesaplaZekat === "function" && document.getElementById("zekat-sonuc")) hesaplaZekat();
    fetchLiveRates();
});