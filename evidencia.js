// =====================================================================
//  EVIDÊNCIA DO WHATSAPP — leitura do texto copiado do WhatsApp
//  Só funções de texto: não guardam nada. A tela fica no index.html.
//
//  Formato gravado na planilha (uma mensagem):
//    "G1 do 06 não está partindo" – João 07:42, 22/12/2026, grupo "Manutenção VLT"
//  Várias mensagens da mesma falha: separadas por "; "
// =====================================================================
var EV = (function() {

  function p2(n) { return ('0' + n).slice(-2); }
  function fmtData(d) { return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  // tira marcas invisíveis que o WhatsApp põe no texto copiado
  function limpar(s) {
    return String(s || '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .replace(/[\u00a0\u202f]/g, ' ').replace(/\r\n?/g, '\n');
  }

  function montarData(d, m, a) {
    d = +d; m = +m; a = +a;
    if (a < 100) a += 2000;
    if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12 && a >= 2000 && a <= 2100)) return '';
    var dt = new Date(a, m - 1, d);
    if (dt.getMonth() !== m - 1) return '';
    return fmtData(dt);
  }
  function horaOk(h, mi) {
    h = +h; mi = +mi;
    return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 ? p2(h) + ':' + p2(mi) : '';
  }
  function limparAutor(a) {
    return String(a || '').replace(/^[~\-–•]\s*/, '').replace(/\s+/g, ' ').trim();
  }

  // ---------- 1) Texto copiado do WhatsApp ----------
  // Android: "[22/12/2026 07:42] João: texto"   ou   "[07:42, 22/12/2026] João: texto"
  // iPhone:  "[22/12/2026, 07:42:10] João: texto"
  // Exportado: "22/12/2026 07:42 - João: texto"
  // O ano pode não vir: "[29/12, 17:53] Jânio CCO: texto" (o ano é deduzido pela data de hoje)
  var RE_A = /^\[(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?,?\s+(\d{1,2}):(\d{2})(?::\d{2})?\]\s*([^:]{1,60}?):\s?(.*)$/;
  var RE_B = /^\[(\d{1,2}):(\d{2})(?::\d{2})?,?\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\]\s*([^:]{1,60}?):\s?(.*)$/;
  var RE_C = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?,?\s+(\d{1,2}):(\d{2})\s*-\s*([^:]{1,60}?):\s?(.*)$/;

  function anoProvavel(mes, hoje) {
    hoje = hoje || new Date();
    return +mes > hoje.getMonth() + 1 ? hoje.getFullYear() - 1 : hoje.getFullYear();   // "29/12" visto em janeiro = ano passado
  }

  function parseColado(texto, hoje) {
    var linhas = limpar(texto).split('\n');
    var msgs = [], atual = null, achouCabecalho = false;
    linhas.forEach(function(l) {
      var m, msg = null;
      if ((m = l.match(RE_A)) || (m = l.match(RE_C))) {
        msg = { data: montarData(m[1], m[2], m[3] || anoProvavel(m[2], hoje)), hora: horaOk(m[4], m[5]), autor: limparAutor(m[6]), texto: m[7] };
      } else if ((m = l.match(RE_B))) {
        msg = { data: montarData(m[3], m[4], m[5] || anoProvavel(m[4], hoje)), hora: horaOk(m[1], m[2]), autor: limparAutor(m[6]), texto: m[7] };
      }
      if (msg) { achouCabecalho = true; msgs.push(msg); atual = msg; }
      else if (atual) atual.texto += '\n' + l;            // continuação da mensagem anterior
      else if (l.trim()) {                                  // texto solto (uma mensagem só)
        if (!msgs.length) msgs.push({ data: '', hora: '', autor: '', texto: '' });
        msgs[0].texto += (msgs[0].texto ? '\n' : '') + l;
      }
    });
    msgs.forEach(function(x) { x.texto = x.texto.replace(/\s*\n\s*/g, ' ').trim(); });
    return { mensagens: msgs.filter(function(x) { return x.texto; }), completo: achouCabecalho };
  }

  // ---------- 3) Sugestão de falha pelo texto ----------
  function sugerirFalha(texto) {
    var s = ' ' + semAcento(texto).toLowerCase() + ' ';
    var vlt = null, sis = null, m;
    if ((m = s.match(/(?:vlt|mac)\s*-?\s*0?([4678])\b/))) vlt = m[1];      // "VLT 06", "Mac 06", "MAC8"
    else if ((m = s.match(/\b(?:do|no|o|ao|pro|para o|pra o)\s+0?([4678])\b/))) vlt = m[1];
    else if ((m = s.match(/\b0([4678])\b/))) vlt = m[1];
    if ((m = s.match(/\bg\s*-?\s*([12])\b/)) || (m = s.match(/gerador\s*(?:n[o°º.]?\s*)?([12])\b/))) sis = 'g' + m[1];
    else if ((m = s.match(/\bp\.?\s*p\.?\s*-?\s*([12])\b/)) || (m = s.match(/power\s*-?\s*pack\s*(?:n[o°º.]?\s*)?([12])\b/)) ||
             (m = s.match(/\bmotor\s*(?:n[o°º.]?\s*)?([12])\b/))) sis = 'pp' + m[1];           // "motor 1" = powerpack 1 (sugestão)
    else if (/incendi/.test(s)) sis = 'inc';
    else if (/ar[- ]?condicionado|\bar[- ]cond|\ba\/c\b|refrigera/.test(s)) sis = 'ac';
    else if (/\bcarro/.test(s)) sis = 'car';
    return { vlt: vlt ? '0' + vlt : null, sis: sis };
  }

  // ---------- 4) Texto final ----------
  function formatar(msg, grupo) {
    var t = String(msg.texto || '').replace(/\s+/g, ' ').trim().replace(/^["“”]+|["“”]+$/g, '');
    return '"' + t + '" – ' + msg.autor.trim() + ' ' + msg.hora + ', ' + msg.data + ', grupo "' + String(grupo).trim() + '"';
  }

  return { parseColado: parseColado, sugerirFalha: sugerirFalha, formatar: formatar, limpar: limpar };
})();
if (typeof module !== 'undefined') module.exports = EV;
