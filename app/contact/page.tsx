"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { LegalShell } from "@/components/legal-shell";
import { MapPinIcon, PhoneIcon, ClockIcon, CheckIcon } from "@/components/icons";
import { BUSINESS, PHONE_URL, whatsappUrl } from "@/lib/business";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [interest, setInterest] = useState("Harga grosir");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const text = [
      `Halo Ecco Frozen Food, saya ${name || "(nama)"}.`,
      company ? `Perusahaan: ${company}.` : "",
      `Kebutuhan: ${interest}.`,
      message ? `Pesan: ${message}` : "",
      phone ? `Nomor saya: ${phone}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    window.open(whatsappUrl(text), "_blank");
    setSent(true);
  };

  return (
    <LegalShell
      title="Hubungi Ecco Frozen Food"
      subtitle="Tim kami siap membantu kebutuhan pasokan, permintaan sampel, dan kerja sama mitra."
    >
      <div className="contact-grid">
        <div className="contact-info">
          <h2>Kantor &amp; Cold Storage</h2>
          <ul className="contact-list">
            <li>
              <span className="contact-icon">
                <MapPinIcon size={18} />
              </span>
              <div>
                <strong>Alamat</strong>
                <p>{BUSINESS.address}</p>
              </div>
            </li>
            <li>
              <span className="contact-icon">
                <PhoneIcon size={18} />
              </span>
              <div>
                <strong>WhatsApp Admin / Sales</strong>
                <p>
                  <a href={whatsappUrl()} target="_blank" rel="noreferrer">
                    {BUSINESS.whatsappDisplay}
                  </a>
                </p>
              </div>
            </li>
            <li>
              <span className="contact-icon">
                <PhoneIcon size={18} />
              </span>
              <div>
                <strong>Telepon</strong>
                <p>
                  <a href={PHONE_URL}>{BUSINESS.phone}</a>
                </p>
              </div>
            </li>
            <li>
              <span className="contact-icon">
                <ClockIcon size={18} />
              </span>
              <div>
                <strong>Jam operasional</strong>
                <p>{BUSINESS.hours}</p>
              </div>
            </li>
          </ul>

          <p className="contact-note">
            Sudah menjadi mitra? Masuk ke{" "}
            <Link href="/login" className="text-link">
              portal mitra
            </Link>{" "}
            untuk memesan lebih cepat.
          </p>
        </div>

        <div className="contact-form-card">
          <h2>Kirim pesan cepat</h2>
          <p className="panel-subtitle">
            Formulir ini membuka WhatsApp dengan pesan yang sudah terisi.
          </p>
          <form className="form-stack" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="contact-name">Nama</label>
              <input
                id="contact-name"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="contact-company">Nama usaha</label>
              <input
                id="contact-company"
                className="input"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="contact-phone">Nomor WhatsApp</label>
              <input
                id="contact-phone"
                className="input"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="contact-interest">Kebutuhan</label>
              <select
                id="contact-interest"
                className="input"
                value={interest}
                onChange={(event) => setInterest(event.target.value)}
              >
                <option>Harga grosir</option>
                <option>Permintaan sampel</option>
                <option>Kerja sama distributor</option>
                <option>Katering / acara</option>
                <option>Lainnya</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="contact-message">Pesan</label>
              <textarea
                id="contact-message"
                className="input"
                rows={4}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              <PhoneIcon size={18} />
              Kirim via WhatsApp
            </button>
            {sent && (
              <p className="form-success" role="status">
                <CheckIcon size={16} /> WhatsApp dibuka di tab baru. Jika tidak terbuka,
                hubungi {BUSINESS.whatsappDisplay} atau {BUSINESS.phone}.
              </p>
            )}
          </form>
        </div>
      </div>
    </LegalShell>
  );
}
