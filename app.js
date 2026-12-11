const RATES = {
    USD: 35.20,
    EUR: 37.10,
    GBP: 44.50,
    ALTIN: 3150.0,
    CEYREK: 5150.0,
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
        "t-status": RATES.source
    };
    Object.keys(map).forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = map[id];
    });
}

async function fetchLiveRates() {
    try {
        const res = await fetch("https://open.er-api.com/v6/latest/USD");
        if (!res.ok) throw new Error("API error");
        const data = await res.json();
        if (data && data.rates && data.rates.TRY) {
            const usdTry = data.rates.TRY;
            RATES.USD = usdTry;
            RATES.EUR = usdTry / (data.rates.EUR || 0.94);
            RATES.GBP = usdTry / (data.rates.GBP || 0.79);
            RATES.source = "Güncel Döviz API";
        }
    } catch (e) {
        RATES.source = "Gösterge Kur";
    }
    updateTickerUI();
    if (typeof hesaplaCevirici === "function") hesaplaCevirici();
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

    box.style.display = "block";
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
    const box = document.getElementById("zekat-sonuc");
    if (box) box.style.display = "none";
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
    USD: { "2026": 35.20, "2025": 33.40, "2024": 32.80, "2023": 23.75, "2022": 16.56, "2021": 8.88, "2020": 7.01 },
    EUR: { "2026": 37.10, "2025": 35.80, "2024": 35.40, "2023": 25.70, "2022": 17.39, "2021": 10.48, "2020": 8.03 }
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
    updateTickerUI();
    fetchLiveRates();
});
