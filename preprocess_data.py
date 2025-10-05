# preprocess_data.py
import json

def create_training_data(raw_log_path='src/database/data/users.jsonl', output_path='src/database/data/training_dataset.jsonl'):
    """
    Membaca log mentah dan mengubahnya menjadi dataset untuk fine-tuning.
    Fokus pada pasangan: perintah -> respons bot.
    """
    print(f"Membaca data dari {raw_log_path}...")
    
    processed_count = 0
    with open(raw_log_path, 'r', encoding='utf-8') as infile, \
         open(output_path, 'w', encoding='utf-8') as outfile:
        
        # Simpan sementara pesan bot untuk dicocokkan dengan perintah pengguna
        bot_messages = {} # key: message_id, value: text
        
        for line in infile:
            try:
                log = json.loads(line)
                
                # Pastikan ini adalah pesan teks
                msg = log.get('message', {})
                text = msg.get('conversation') or msg.get('extendedTextMessage', {}).get('text', '')
                if not text:
                    continue
                
                # Jika pesan dari bot, simpan untuk referensi
                if log.get('key', {}).get('fromMe', False):
                    context_info = msg.get('contextInfo', {})
                    quoted_msg_id = context_info.get('stanzaId')
                    if quoted_msg_id:
                        bot_messages[quoted_msg_id] = text
                
                # Jika pesan dari pengguna dan merupakan perintah
                elif text.startswith(('/', '.')):
                    user_command_id = log.get('key', {}).get('id')
                    
                    # Cek apakah ada respons dari bot untuk perintah ini
                    if user_command_id in bot_messages:
                        instruction = text[1:] # Hapus prefix
                        response = bot_messages[user_command_id]
                        
                        # Buat format yang diterima oleh model training
                        dataset_entry = {
                            "text": f"<s>[INST] {instruction} [/INST] {response} </s>"
                        }
                        
                        outfile.write(json.dumps(dataset_entry) + '\n')
                        processed_count += 1

            except (json.JSONDecodeError, AttributeError):
                continue # Lewati baris yang rusak
                
    print(f"Selesai! {processed_count} pasangan instruksi-respons berhasil dibuat di {output_path}")

# Jalankan fungsi
create_training_data()