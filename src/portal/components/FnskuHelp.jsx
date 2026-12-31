import PropTypes from "prop-types";
import { useT } from "../i18n";

/** Explains what an FNSKU is and where a new seller finds it. */
const FnskuHelp = ({ onClose }) => {
  const { t } = useT();
  return (
    <div className="col-span-2 sm:col-span-12 bg-third/5 border border-third/20 rounded-xl px-4 py-3 text-sm text-gray-700">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold text-primary">{t("fnskuHelp.title")}</p>
        <button type="button" onClick={onClose} className="text-xs font-semibold text-third">{t("fnskuHelp.close")}</button>
      </div>
      <p className="mt-1">{t("fnskuHelp.what")}</p>
      <p className="mt-3 font-semibold text-primary">{t("fnskuHelp.whereTitle")}</p>
      <ol className="list-decimal pl-5 mt-1 space-y-1">
        <li>{t("fnskuHelp.step1")}</li>
        <li>{t("fnskuHelp.step2")}</li>
        <li>{t("fnskuHelp.step3")}</li>
      </ol>
      <p className="mt-3 text-xs text-gray-500">{t("fnskuHelp.b0")}</p>
    </div>
  );
};

FnskuHelp.propTypes = { onClose: PropTypes.func.isRequired };

export default FnskuHelp;
