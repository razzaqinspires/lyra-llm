# train_orion_e1.py
# Membutuhkan library: pip install transformers datasets peft trl bitsandbytes accelerate
import torch
from datasets import load_dataset
from transformers import AutoTokenizer, AutoModelForCausalLM, TrainingArguments, BitsAndBytesConfig
from peft import LoraConfig, get_peft_model
from trl import SFTTrainer

# 1. Konfigurasi Model & Tokenizer
model_name = "google/gemma-2b-it" # Model dasar kita
new_model_name = "Orion-e1-v1" # Nama untuk model hasil fine-tuning kita

# Konfigurasi LoRA untuk training yang efisien
lora_config = LoraConfig(
    r=8,
    target_modules=["q_proj", "o_proj", "k_proj", "v_proj", "gate_proj", "up_proj", "down_proj"],
    task_type="CAUSAL_LM",
)

# Konfigurasi kuantisasi untuk menghemat memori GPU
bnb_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_compute_dtype=torch.bfloat16
)

# Muat model dasar dan tokenizer
model = AutoModelForCausalLM.from_pretrained(model_name, quantization_config=bnb_config, device_map="auto")
tokenizer = AutoTokenizer.from_pretrained(model_name)
tokenizer.pad_token = tokenizer.eos_token

# 2. Muat Dataset
dataset = load_dataset("json", data_files="training_dataset.jsonl", split="train")

# 3. Konfigurasi Training
training_args = TrainingArguments(
    output_dir="./results",
    num_train_epochs=3, # Jumlah siklus belajar
    per_device_train_batch_size=4,
    logging_dir='./logs',
    logging_steps=10,
    learning_rate=2e-4,
)

# 4. Inisialisasi Trainer
trainer = SFTTrainer(
    model=model,
    tokenizer=tokenizer,
    train_dataset=dataset,
    peft_config=lora_config,
    dataset_text_field="text",
    args=training_args,
    max_seq_length=512,
)

# 5. Mulai Proses Fine-Tuning!
print("Memulai proses fine-tuning Orion-e1...")
trainer.train()
print("Training selesai!")

# 6. Simpan model yang sudah dilatih
trainer.save_model(new_model_name)
print(f"Model berhasil disimpan di direktori ./{new_model_name}")