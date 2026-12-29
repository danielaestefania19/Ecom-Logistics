import { useEffect } from "react";
import PropTypes from "prop-types";
import Markdown from "react-markdown";
import Seo from "../seo/Seo";
import { useLanguage } from "../i18n/LanguageContext";
import Navbar from "../home/Navbar";
import Footer from "../home/Footer";
import { legalDocs } from "./legalContent";

const components = {
  h2: ({ children }) => <h2 className="text-xl sm:text-2xl font-bold text-primary mt-10 mb-3">{children}</h2>,
  p: ({ children }) => <p className="text-gray-700 leading-relaxed mb-4">{children}</p>,
  ul: ({ children }) => <ul className="list-disc pl-6 space-y-2 mb-4 text-gray-700 leading-relaxed">{children}</ul>,
  a: ({ href, children }) => <a href={href} className="text-third underline underline-offset-2">{children}</a>,
};

const LegalPage = ({ doc }) => {
  const { t, language } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  const { path } = legalDocs[doc];
  const content = legalDocs[doc][lang];

  // Braces matter: scrollTo returns a promise in newer Chrome, which React would try to run as cleanup.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <>
      <Seo title={content.seoTitle} description={content.seoDescription} path={path} lang={lang} />
      <div className="bg-white">
        <Navbar />
        <main className="max-w-3xl mx-auto px-6 sm:px-8 py-14 sm:py-20">
          <h1 className="text-3xl sm:text-4xl font-bold text-primary mb-2">
            {t(doc === "privacy" ? "footerPrivacy" : "footerTerms")}
          </h1>
          <p className="text-gray-500 text-sm mb-8">{content.updated}</p>
          <Markdown components={components}>{content.body}</Markdown>
        </main>
        <Footer />
      </div>
    </>
  );
};

LegalPage.propTypes = { doc: PropTypes.oneOf(["privacy", "terms"]).isRequired };

export default LegalPage;
