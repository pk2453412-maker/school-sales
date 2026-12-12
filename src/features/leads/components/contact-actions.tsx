import { ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  isIndianMobile,
  normalizeIndianPhone,
  toIndianE164,
} from "@/features/leads/lead.utils";
import { CallButton } from "@/features/calling/components/call-button";

export function ContactActions({
  schoolName,
  contactPersonName,
  phone,
  alternatePhone,
  email,
  website,
  leadId,
  timeZone,
  optedOut = false,
  phoneNeedsVerification = false,
}: {
  schoolName: string;
  contactPersonName?: string | null;
  phone: string;
  alternatePhone: string | null;
  email: string | null;
  website: string | null;
  leadId?: string;
  timeZone?: string;
  optedOut?: boolean;
  phoneNeedsVerification?: boolean;
}) {
  const whatsappNumber = normalizeIndianPhone(phone);
  const callNumber = toIndianE164(phone) ?? phone;
  const canUseWhatsApp = isIndianMobile(phone);
  const whatsappUrl =
    whatsappNumber && canUseWhatsApp
      ? `https://wa.me/91${whatsappNumber}`
      : null;
  return (
    <div className="flex flex-wrap gap-2">
      {leadId && timeZone ? (
        <CallButton
          leadId={leadId}
          schoolName={schoolName}
          contactPersonName={contactPersonName ?? null}
          phone={phone}
          alternatePhone={alternatePhone}
          phoneNeedsVerification={phoneNeedsVerification}
          optedOut={optedOut}
          timeZone={timeZone}
        />
      ) : (
        <>
          {!optedOut && !phoneNeedsVerification && phone && (
            <a
              href={`tel:${callNumber}`}
              className={buttonVariants({ variant: "primary" })}
            >
              <Phone className="size-4" aria-hidden="true" />
              Call school
            </a>
          )}
          {!optedOut && !phoneNeedsVerification && whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open WhatsApp for ${schoolName}`}
              className={buttonVariants({ variant: "outline" })}
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              WhatsApp
            </a>
          )}
        </>
      )}
      {!leadId && !optedOut && !phoneNeedsVerification && alternatePhone && (
        <a
          href={`tel:${toIndianE164(alternatePhone) ?? alternatePhone}`}
          className={buttonVariants({ variant: "outline" })}
        >
          <Phone className="size-4" aria-hidden="true" />
          Call alternate
        </a>
      )}
      {!optedOut && email && (
        <a
          href={`mailto:${email}`}
          className={buttonVariants({ variant: "outline" })}
        >
          <Mail className="size-4" aria-hidden="true" />
          Email
        </a>
      )}
      {website && (
        <a
          href={website}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "outline" })}
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          Website
        </a>
      )}
    </div>
  );
}
