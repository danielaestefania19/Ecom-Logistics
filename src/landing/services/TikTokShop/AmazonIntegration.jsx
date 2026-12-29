import { Link } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext";

/** Describes the upcoming Amazon order connection. Amazon reviews this text for API access. */
const AmazonIntegration = () => {
  const { t } = useLanguage();

  return (
    <section id="amazon-integration" className="bg-primary text-white px-6 sm:px-8 py-16 sm:py-20">
      <div className="max-w-5xl mx-auto">
        <span className="inline-block bg-third text-white text-xs font-bold px-3 py-1.5 rounded-full mb-4">
          {t("amazonIntegration.badge")}
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold mb-4">{t("amazonIntegration.title")}</h2>
        <p className="text-gray-300 max-w-3xl leading-relaxed mb-10">{t("amazonIntegration.intro")}</p>
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-10">
          {t("amazonIntegration.steps").map((step, i) => (
            <li key={step.title} className="border-t border-white/20 pt-5">
              <h3 className="font-semibold text-lg mb-2">{i + 1}. {step.title}</h3>
              <p className="text-gray-300 text-sm leading-relaxed">{step.text}</p>
            </li>
          ))}
        </ol>
        <p className="text-gray-300 text-sm">
          {t("amazonIntegration.privacy")}{" "}
          <Link to="/privacy-policy" className="text-white underline underline-offset-4">
            {t("amazonIntegration.privacyLink")}
          </Link>
        </p>
      </div>
    </section>
  );
};

export default AmazonIntegration;
