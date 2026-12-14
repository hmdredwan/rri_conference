import Image from "next/image";

export default function SiteFooter() {
  return (
    <footer>
      <a href="/" className="footer-brand">
        <Image
          className="footer-logo"
          src="/rri-logo.png"
          alt=""
          width={56}
          height={56}
        />
        <span>River Research Institute</span>
      </a>
      <div className="footer-links">
        <a href="/research">Research</a>
        <a href="/conferences">Conferences</a>
        <a href="/articles">All Articles</a>
        <a href="/about">About</a>
        <a href="/auth">Join us</a>
      </div>
      <div className="footer-meta">
        <p className="footer-note">Independent thinking for a water-secure world.</p>
        <p className="footer-copyright">
          &copy; {new Date().getFullYear()} River Research Institute. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
