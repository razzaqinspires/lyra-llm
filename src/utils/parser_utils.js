// Formatted by Razzaq-Formatter ✨

export function extractCode(rawResponse) {
  if (!rawResponse) return '';
  const match = rawResponse.match(
    /```(?:javascript|js|json)\n([\s\S]*?)\n```/i
  );
  return match ? match[1].trim() : rawResponse.trim();
}

export function extractJson(rawResponse) {
  if (!rawResponse || typeof rawResponse !== 'string') return null;

  const firstBrace = rawResponse.indexOf('{');
  const lastBrace = rawResponse.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) {
    return null;
  }

  const jsonString = rawResponse.substring(firstBrace, lastBrace + 1);

  try {
    return JSON.parse(jsonString);
  } catch (error) {
    console.warn(
      '[ParserUtils] Parsing JSON standar gagal, mencoba metode toleran...'
    );
    try {
      const obj = new Function(`return ${jsonString}`)();
      return obj;
    } catch (fallbackError) {
      console.error(
        '[ParserUtils] Gagal mem-parsing JSON yang diekstrak setelah fallback:',
        fallbackError.message
      );
      console.error('[ParserUtils] Data Bermasalah:', jsonString);
      return null;
    }
  }
}
