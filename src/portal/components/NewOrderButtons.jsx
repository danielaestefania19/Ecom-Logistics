import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { btnPrimary } from "./ui";

/** The two kinds of order a client can create. */
const NewOrderButtons = () => {
  const { t } = useT();
  return (
    <div className="flex flex-col sm:flex-row flex-wrap gap-2">
      <Link to="/portal/orders/new" className={btnPrimary}>+ {t("nav.newPrepOrder")}</Link>
      <Link to="/portal/fulfillment/new" className={btnPrimary}>+ {t("nav.newPickPack")}</Link>
    </div>
  );
};

export default NewOrderButtons;
