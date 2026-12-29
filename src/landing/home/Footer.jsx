import LogoPrincipal2 from "../../assets/LogoPrincipal2.png";
import facebook from "../../assets/facebook.png";
import instagram from "../../assets/instagram.png";
import tiktokicono from "../../assets/tiktokicono.png";
import { Link, useNavigate } from "react-router-dom";
import { useLanguage } from "../i18n/LanguageContext";
import { SITE } from "../seo/siteData";

export default function Footer() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const handleNavigate = (path) => () => {
    navigate(path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="bg-primary text-white">
      <div className="max-w-7xl mx-auto px-8 pt-10 pb-6 flex justify-center md:justify-start">
        <img src={LogoPrincipal2} alt="e-com LOGISTICS" className="h-12" />
      </div>
      <div className="flex justify-center">
        <div className="border-t border-slate-600 w-3/4" />
      </div>
      <div className="max-w-7xl mx-auto px-8 py-16 flex flex-col md:flex-row justify-end">
        <div className="w-full md:w-1/2 flex flex-col sm:flex-row flex-wrap gap-y-10 gap-x-12 text-sm items-start justify-start text-left sm:justify-between sm:text-left">
          <div className="w-full sm:w-auto">
            <h3 className="font-semibold mb-3">{t("footerInformation")}</h3>
            <ul className="space-y-1">
              <li>
                <a
                  onClick={() => {
                    navigate("/home");
                    setTimeout(() => {
                      const target = document.getElementById("services");
                      if (target) {
                        target.scrollIntoView({ behavior: "smooth" });
                      }
                    }, 100);
                  }}
                  className="cursor-pointer"
                >
                  {t("footerServices")}
                </a>
              </li>
              <li>
                <a onClick={handleNavigate("/pricing")} className="cursor-pointer">
                  {t("footerPricing")}
                </a>
              </li>
              <li>
                <a onClick={handleNavigate("/about-us")} className="cursor-pointer">
                  {t("footerAbout")}
                </a>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:underline">{t("footerPrivacy")}</Link>
              </li>
              <li>
                <Link to="/terms-of-service" className="hover:underline">{t("footerTerms")}</Link>
              </li>
            </ul>
          </div>
          <div className="w-full sm:w-auto">
            <h4 className="font-semibold mb-3">{t("footerContact")}</h4>
            <p className="leading-relaxed">
              {SITE.nap.streetAddress}<br />
              {SITE.nap.addressLocality}, {SITE.nap.addressRegion} {SITE.nap.postalCode}
            </p>
            <p className="leading-relaxed mt-3">
              <a href={SITE.nap.phoneHref} className="hover:underline">
                {SITE.nap.phone}
              </a>
              <br />
              <a href={`mailto:${SITE.nap.email}`} className="hover:underline">
                {SITE.nap.email}
              </a>
            </p>
          </div>
          <div className="w-full sm:w-auto">
            <h4 className="font-semibold mb-3">{t("footerFindUs")}</h4>
            <div className="flex justify-start gap-4 mt-2">
              <a
                href="https://www.facebook.com/ecomlogistics"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
              >
                <img src={facebook} alt="Facebook" className="h-8" />
              </a>
              <a
                href="https://www.instagram.com/ecomlogistics"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
              >
                <img src={instagram} alt="Instagram" className="h-8" />
              </a>
              <a
                href="https://www.tiktok.com/@ecomlogistics"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok"
              >
                <img src={tiktokicono} alt="TikTok" className="h-8" />
              </a>
            </div>
          </div>
        </div>
      </div>
      <div className="flex justify-center">
        <div className="border-t border-slate-600 w-3/4" />
      </div>
      <div className="text-center text-xs py-6">
        ©{new Date().getFullYear()} {SITE.name}. {t("footerRights")}
      </div>
    </footer>
  );
}
