// =====================================================================
//  EVIDÊNCIA DO WHATSAPP — leitura do texto colado e do print (OCR)
//  Só funções de texto: não guardam nada. A tela fica no index.html.
//
//  Formato gravado na planilha (uma mensagem):
//    "G1 do 06 não está partindo" – João 07:42, 22/12/2026, grupo "Manutenção VLT"
//  Várias mensagens da mesma falha: separadas por "; "
// =====================================================================
var EV = (function() {
  var MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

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

  // ---------- 2) Texto lido do print (OCR) ----------
  // Cabeçalho do dia: "HOJE", "ONTEM", "22 DE DEZEMBRO DE 2026", "22/12/2026", "SEGUNDA-FEIRA"
  function dataPorCabecalho(linha, hoje) {
    hoje = hoje || new Date();
    var s = semAcento(linha).toLowerCase().replace(/[^a-z0-9\/ -]/g, ' ').replace(/\s+/g, ' ').trim();
    var m;
    if (/^hoje$/.test(s)) return fmtData(hoje);
    if (/^ontem$/.test(s)) { var o = new Date(hoje); o.setDate(o.getDate() - 1); return fmtData(o); }
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) return montarData(m[1], m[2], m[3]);
    if ((m = s.match(/^(\d{1,2}) de ([a-z]+)(?: de (\d{4}))?$/))) {
      var mes = MESES.indexOf(m[2]);
      if (mes < 0) return '';
      var ano = m[3] ? +m[3] : hoje.getFullYear();
      if (!m[3] && mes > hoje.getMonth()) ano--;       // "22 de dezembro" visto em janeiro
      return montarData(m[1], mes + 1, ano);
    }
    if ((m = s.match(/^(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[ -]feira)?$/))) {
      var alvo = SEMANA.indexOf(m[1]), d = new Date(hoje);
      for (var i = 1; i <= 7; i++) { d.setDate(d.getDate() - 1); if (d.getDay() === alvo) return fmtData(d); }
    }
    return '';
  }

  // Acha o cabeçalho do dia mesmo com sujeira em volta (ex.: sobre uma foto: "Fl &| Terça-feira N Em mm").
  // Só vale se o resto da linha for só pedacinhos (até 2 letras), para não confundir com "na segunda o VLT…"
  function cabecalhoNaLinha(l, hoje) {
    var d = dataPorCabecalho(l, hoje);
    if (d) return d;
    var s = semAcento(l).toLowerCase();
    var re = /(hoje|ontem|(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[ -]feira)?|\d{1,2} de [a-z]+(?: de \d{4})?|\d{1,2}\/\d{1,2}\/\d{2,4})/;
    var m = s.match(re);
    if (!m) return '';
    var resto = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).split(/\s+/).filter(String);
    if (resto.some(function(t) { return (t.match(/[a-z]/g) || []).length > 2 || /\d{1,2}[:.]\d{2}/.test(t); })) return '';
    return dataPorCabecalho(m[0], hoje);
  }

  function pareceAutor(l) {
    var s = l.replace(/^[~\-–•]\s*/, '').trim();
    if (!s || s.length > 40) return false;
    if (/^\+?\d[\d\s().-]{8,}$/.test(s)) return true;                     // telefone
    if (/^[~\-–•]\s*[A-ZÀ-Ý]/.test(l.trim()) && s.split(/\s+/).length <= 4) return true;   // "~ João" (o OCR às vezes lê "~" como "-")
    var ws = s.split(/\s+/);
    if (ws.length > 4) return false;
    return ws.every(function(w) { return /^[A-ZÀ-Ý][A-Za-zÀ-ÿ'.]*$/.test(w); });
  }

  var RUIDO = /criptografia|protegidas com|voce adicionou|entrou usando|saiu$|removeu|mudou o (nome|icone)|criou o grupo|mensagem apagada|esta mensagem foi apagada|^digite uma mensagem|^mensagem$|^encaminhada$/i;

  function letras(l) { return (String(l).match(/[A-Za-zÀ-ÿ]/g) || []).length; }
  // linha que é sujeira do print (ícones, reações, papel de parede, barra de digitar)
  function lixo(l) {
    var sa = semAcento(l).toLowerCase().trim();
    if (letras(l) < 3) return true;
    if (/^\W*mensagem\b/.test(sa) || /\bonline$|^\d+ online|^visto por|^digitando/.test(sa)) return true;
    var ts = l.split(/\s+/).filter(String);
    var curtos = ts.filter(function(t) { return letras(t) <= 1; }).length;
    return ts.length >= 2 && curtos / ts.length > 0.6;
  }
  // tira símbolos/letras soltas antes do nome ("& Lima Agente", "e Jânio CCO")
  function semPrefixo(l) { return String(l).replace(/^(?:\S{1,2}\s+)+(?=[A-ZÀ-Ý~+])/, '').replace(/^[^A-Za-zÀ-ÿ~+]+/, '').trim(); }

  function normGrupo(s) { return semAcento(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function distancia(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) d[i] = [i];
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  // procura um dos grupos cadastrados no topo do print (tolera erros do leitor)
  function acharGrupoConhecido(linhas, conhecidos) {
    var melhor = null, nota = 1;
    linhas.forEach(function(l) {
      var nl = normGrupo(l);
      (conhecidos || []).forEach(function(g) {
        var ng = normGrupo(g);
        if (ng.length < 3) return;
        if (nl.indexOf(ng) >= 0) { melhor = g; nota = 0; return; }
        for (var k = 0; k + ng.length <= nl.length + 2; k++) {
          var r = distancia(ng, nl.substr(Math.max(0, k), ng.length)) / ng.length;
          if (r < nota && r <= 0.3) { nota = r; melhor = g; }
        }
      });
    });
    return melhor;
  }

  function parseOCR(texto, hoje, gruposConhecidos) {
    hoje = hoje || new Date();
    var linhas = limpar(texto).split('\n').map(function(l) { return l.replace(/\s+/g, ' ').trim(); }).filter(String);
    var grupo = '', ini = 0;

    // barra de status do celular (começa com o relógio)
    if (linhas.length && /^\d{1,2}[:.]\d{2}\b/.test(linhas[0])) ini = 1;

    // nome do grupo: primeiro tenta os grupos cadastrados; senão, a 1ª linha de texto do topo
    var topo = linhas.slice(ini, ini + 4);
    var conhecido = acharGrupoConhecido(topo, gruposConhecidos);
    for (var k = ini; k < Math.min(linhas.length, ini + 4); k++) {
      var c = semPrefixo(linhas[k]).replace(/[\s\W\d]+$/, '').trim();
      if (cabecalhoNaLinha(linhas[k], hoje) || /(\d{1,2})[:.](\d{2})\s*\S{0,3}$/.test(linhas[k])) break;
      if (letras(c) < 3 || lixo(linhas[k])) continue;
      grupo = c; ini = k + 1; break;
    }
    if (conhecido) grupo = conhecido;
    // pula participantes / "2 online" logo abaixo do nome
    while (ini < linhas.length && /,|toque para|clique para|online|visto por|digitando/i.test(semAcento(linhas[ini]))) ini++;

    var msgs = [], buffer = [], dataAtual = '';
    for (var i = ini; i < linhas.length; i++) {
      var l = linhas[i];
      var dh = cabecalhoNaLinha(l, hoje) || dataPorCabecalho(semPrefixo(l), hoje);
      if (dh) { dataAtual = dh; buffer = []; continue; }
      if (RUIDO.test(semAcento(l))) { buffer = []; continue; }
      // hora no fim da linha ("07:42", "07.42" ou "0742" quando o leitor perde os dois-pontos)
      var m = l.match(/^(.*?)\s*(\d{1,2})[:.](\d{2})\s*\S{0,3}$/) || l.match(/^(.*\S)\s+([01]\d|2[0-3])([0-5]\d)\s*\S{0,2}$/) || l.match(/^()([01]\d|2[0-3])([0-5]\d)$/);
      if (m && !/[:.]/.test(l.slice(-6)) && /\b(?:de|\/)\s*\d{4}$/i.test(l)) m = null;   // "... de 2026" não é hora
      var hora = m ? horaOk(m[2], m[3]) : '';
      if (hora) {
        var partes = buffer.concat(m[1] ? [m[1]] : []);
        // autor: a última linha com cara de nome antes do texto (o que vem antes dela é sujeira)
        var autor = '';
        for (var j = partes.length - 2; j >= 0; j--) {
          var cand = semPrefixo(partes[j]);
          if (pareceAutor(cand)) { autor = limparAutor(cand); partes = partes.slice(j + 1); break; }
        }
        partes = partes.filter(function(x) { return !lixo(x); });
        var t = partes.join(' ').trim();
        if (t) msgs.push({ data: dataAtual, hora: hora, autor: autor, texto: t });
        buffer = [];
      } else {
        buffer.push(l);
      }
    }
    return { mensagens: msgs, grupo: grupo };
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

  return { parseColado: parseColado, parseOCR: parseOCR, sugerirFalha: sugerirFalha, formatar: formatar,
           dataPorCabecalho: dataPorCabecalho, limpar: limpar };
})();
if (typeof module !== 'undefined') module.exports = EV;
