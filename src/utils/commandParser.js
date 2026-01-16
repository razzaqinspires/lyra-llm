// Formatted by Razzaq-Formatter ✨

class CommandParser {
  static parse(text) {
    if (!text) {
      return { command: '', args: [], flags: {} };
    }

    const tokens = text.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
    if (tokens.length === 0) {
      return { command: '', args: [], flags: {} };
    }

    // Perintah adalah token pertama (tanpa prefix)
    const command = tokens.shift().slice(1).toLowerCase();

    const args = [];
    const flags = {};

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];

      if (token.startsWith('--')) {
        const flagName = token.slice(2);
        const nextToken = tokens[i + 1];

        // Cek apakah flag ini memiliki nilai atau hanya flag boolean
        if (nextToken && !nextToken.startsWith('--')) {
          // Flag dengan nilai (e.g., --quality 720p)
          flags[flagName] = this._unquote(nextToken);
          i++; // Lewati token nilai
        } else {
          // Flag boolean (e.g., --audio-only)
          flags[flagName] = true;
        }
      } else {
        // Ini adalah argumen biasa
        args.push(this._unquote(token));
      }
    }

    return { command, args, flags };
  }

  /**
   * Helper untuk menghapus tanda kutip dari string.
   * @param {string} str String yang mungkin memiliki kutip.
   * @returns {string} String tanpa kutip.
   */
  static _unquote(str) {
    if (
      (str.startsWith('"') && str.endsWith('"')) ||
      (str.startsWith("'") && str.endsWith("'"))
    ) {
      return str.slice(1, -1);
    }
    return str;
  }
}

export default CommandParser;
