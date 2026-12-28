import { bech32m } from "@scure/base";
import { Address } from "./wasm.js";

/**
 * Describes the recipient's delivery requirement separately from account identity.
 *
 * @example
 * import type { RecipientRequirement } from "@provablehq/sdk/mainnet.js";
 * const requirement: RecipientRequirement = "public";
 */
export type RecipientRequirement = "unspecified" | "public";

/**
 * Preserves account identity and payment instructions through review and retries.
 *
 * Frozen results contain only strings and can be serialized as JSON. Parsing a
 * restored object validates its addresses and requirement again.
 *
 * @property canonicalAddress Validated aleo1 address for chain inputs and identity comparisons.
 * @property suppliedAddress Original validated spelling, including an ARC-0031 marker if supplied.
 * @property recipientRequirement Public delivery for exchange recipients; otherwise unspecified.
 *
 * @example
 * import { parsePaymentRecipient, type PaymentRecipient } from "@provablehq/sdk/mainnet.js";
 * const recipient: PaymentRecipient = parsePaymentRecipient(
 *     "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u",
 * );
 */
export interface PaymentRecipient {
    readonly canonicalAddress: string;
    readonly suppliedAddress: string;
    readonly recipientRequirement: RecipientRequirement;
}

/**
 * Accepts an address string or a previously parsed, possibly JSON-restored recipient.
 *
 * @example
 * import type { PaymentRecipientInput } from "@provablehq/sdk/mainnet.js";
 * const input: PaymentRecipientInput =
 *     "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u";
 */
export type PaymentRecipientInput = string | PaymentRecipient;

/**
 * Describes actual recipient delivery established by the payment integration.
 *
 * Use "unknown" when the selected deployment's delivery cannot be established.
 * Source funds and fee visibility do not determine this value.
 *
 * @example
 * import type { PaymentDelivery } from "@provablehq/sdk/mainnet.js";
 * // credits.aleo/transfer_private_to_public credits the recipient's public balance.
 * const delivery: PaymentDelivery = "public";
 */
export type PaymentDelivery = "public" | "private" | "unknown";

/**
 * Distinguishes invalid input from incompatible or unknown payment delivery.
 *
 * @example
 * import type { PaymentRecipientErrorCode } from "@provablehq/sdk/mainnet.js";
 * const code: PaymentRecipientErrorCode = "public_delivery_required";
 */
export type PaymentRecipientErrorCode =
    | "invalid_address"
    | "invalid_recipient"
    | "public_delivery_required"
    | "unknown_delivery";

/**
 * Reports a payment validation or delivery failure with a machine-readable code.
 *
 * SDK-generated messages omit recipient addresses. Applications can map the
 * code to localized review or refusal messages without parsing error text.
 *
 * @property code Identifies invalid input or the delivery requirement that failed.
 *
 * @example
 * import { PaymentRecipientError, resolvePaymentRecipient } from "@provablehq/sdk/mainnet.js";
 * try {
 *     resolvePaymentRecipient(
 *         "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u",
 *         "private",
 *     );
 * } catch (error) {
 *     if (error instanceof PaymentRecipientError) console.log(error.code);
 * }
 */
export class PaymentRecipientError extends Error {
    /**
     * Creates a payment failure for application-specific error handling.
     *
     * @param code Identifies the failed validation or delivery condition.
     * @param message Explains the refusal without embedding a recipient address.
     *
     * @example
     * import { PaymentRecipientError } from "@provablehq/sdk/mainnet.js";
     * const error = new PaymentRecipientError("unknown_delivery", "Public delivery is unverified");
     */
    constructor(
        readonly code: PaymentRecipientErrorCode,
        message: string,
    ) {
        super(message);
        this.name = "PaymentRecipientError";
    }
}

/**
 * Validates an Aleo payment recipient, including ARC-0031 exchange addresses.
 *
 * Validates the original lowercase spelling, v1 bech32m checksum, canonical
 * payload encoding, and recovered prime-order group point. No trimming or
 * lowercasing is performed. The exchange marker is removed only for validation
 * and canonical identity; its public-delivery instruction is retained.
 *
 * Previously parsed recipients are revalidated, so JSON-restored state can be
 * passed directly. A public requirement survives even when suppliedAddress is
 * canonical; a marked suppliedAddress can never downgrade to unspecified.
 *
 * This does not authorize a payment. Use resolvePaymentRecipient only after
 * establishing the actual delivery semantics of the selected program/route.
 * Runs locally using existing address primitives; no network, signing, or proving
 * operations are performed, and temporary WASM address allocations are freed.
 *
 * @param input Original lowercase payment address or a stored recipient whose addresses and requirement must be revalidated.
 * @returns A frozen recipient that preserves the supplied spelling and public-delivery instruction alongside its canonical account identity.
 * @throws PaymentRecipientError If the address, recovered point, stored identity, or requirement is invalid.
 *
 * @example
 * import { parsePaymentRecipient } from "@provablehq/sdk/mainnet.js";
 * const recipient = parsePaymentRecipient(
 *     "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u",
 * );
 * console.log(recipient.recipientRequirement); // "public"
 */
export function parsePaymentRecipient(
    input: PaymentRecipientInput,
): PaymentRecipient {
    if (typeof input !== "string") {
        if (!input || typeof input !== "object") {
            throw new PaymentRecipientError(
                "invalid_recipient",
                "Invalid payment recipient",
            );
        }
        // Snapshot caller-owned state before validating it. Returned objects are frozen.
        const { suppliedAddress, canonicalAddress, recipientRequirement } =
            input;
        if (
            typeof suppliedAddress !== "string" ||
            typeof canonicalAddress !== "string" ||
            (recipientRequirement !== "unspecified" &&
                recipientRequirement !== "public")
        ) {
            throw new PaymentRecipientError(
                "invalid_recipient",
                "Invalid payment recipient",
            );
        }
        const parsed = parsePaymentRecipient(suppliedAddress);
        if (parsed.canonicalAddress !== canonicalAddress) {
            throw new PaymentRecipientError(
                "invalid_recipient",
                "Payment recipient addresses do not match",
            );
        }
        return Object.freeze({
            ...parsed,
            recipientRequirement:
                parsed.recipientRequirement === "public"
                    ? "public"
                    : recipientRequirement,
        });
    }

    const match = /^aleo(x)?1[023456789acdefghjklmnpqrstuvwxyz]{58}$/.exec(
        input,
    );
    // JS $ also matches before a trailing newline; require the entire original input.
    if (!match || match[0] !== input) {
        throw new PaymentRecipientError(
            "invalid_address",
            "Invalid Aleo payment address",
        );
    }
    const canonicalAddress = match[1]
        ? input.slice(0, 4) + input.slice(5)
        : input;
    try {
        // Decode the v1 checksum, never a checksum computed over the aleox prefix.
        const { bytes } = bech32m.decodeToBytes(canonicalAddress);
        if (bytes.length !== 32) throw new Error("Invalid address width");
        // The fallible bytes API avoids Address.from_string's panic on invalid points.
        const address = Address.fromBytesLe(bytes);
        try {
            if (address.to_string() !== canonicalAddress)
                throw new Error("Noncanonical address");
        } finally {
            address.free();
        }
    } catch {
        throw new PaymentRecipientError(
            "invalid_address",
            "Invalid Aleo payment address",
        );
    }
    return Object.freeze({
        canonicalAddress,
        suppliedAddress: input,
        recipientRequirement: match[1] ? "public" : "unspecified",
    });
}

/**
 * Encodes an exchange recipient by inserting x after aleo without changing its checksum.
 *
 * Validates the input locally, including its recovered group point. Applying the
 * encoder to an existing exchange recipient returns the same spelling. No
 * network, signing, or proving operations are performed.
 *
 * @param input Valid v1 address, exchange address, or stored recipient to encode.
 * @returns The lowercase ARC-0031 exchange address for the same account.
 * @throws PaymentRecipientError If input validation fails.
 *
 * @example
 * import { encodeExchangeAddress } from "@provablehq/sdk/mainnet.js";
 * const exchangeAddress = encodeExchangeAddress(
 *     "aleo1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u",
 * );
 */
export function encodeExchangeAddress(input: PaymentRecipientInput): string {
    const { canonicalAddress } = parsePaymentRecipient(input);
    return canonicalAddress.slice(0, 4) + "x" + canonicalAddress.slice(4);
}

/**
 * Resolves a payment instruction to a canonical chain input after checking delivery.
 *
 * `delivery` describes the actual recipient output, independently of source
 * funds and fee visibility. For custom tokens, routers, bridges, and swaps the
 * integration must establish this from known deployment behavior. A function
 * name or ARC interface signature alone is insufficient. Pass "unknown" when
 * delivery cannot be established; public-only recipients will be refused.
 *
 * Keep the PaymentRecipient in application state; the returned bare address
 * carries no instruction. Generic execution/proving APIs do not apply this
 * policy automatically or rewrite marked literals. Validation runs locally;
 * the function does not inspect program code, query the network, sign, or prove.
 *
 * @param input Payment address or stored recipient whose instruction must be enforced.
 * @param delivery Actual recipient delivery established from the selected deployment and route. Pass "unknown" when it cannot be established.
 * @returns The canonical aleo1 chain input if delivery satisfies the recipient's requirement.
 * @throws PaymentRecipientError If input is invalid, delivery is invalid, or public-only delivery is private or unknown.
 *
 * @example
 * import { parsePaymentRecipient, resolvePaymentRecipient } from "@provablehq/sdk/mainnet.js";
 * const recipient = parsePaymentRecipient(
 *     "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u",
 * );
 * // Known delivery of credits.aleo/transfer_private_to_public.
 * const chainAddress = resolvePaymentRecipient(recipient, "public");
 */
export function resolvePaymentRecipient(
    input: PaymentRecipientInput,
    delivery: PaymentDelivery,
): string {
    const recipient = parsePaymentRecipient(input);
    if (
        delivery !== "public" &&
        delivery !== "private" &&
        delivery !== "unknown"
    ) {
        throw new PaymentRecipientError(
            "unknown_delivery",
            "Invalid payment delivery",
        );
    }
    if (recipient.recipientRequirement === "public") {
        if (delivery === "private") {
            throw new PaymentRecipientError(
                "public_delivery_required",
                "This recipient requires delivery to their public balance",
            );
        }
        if (delivery === "unknown") {
            throw new PaymentRecipientError(
                "unknown_delivery",
                "Cannot establish public delivery for this payment",
            );
        }
    }
    return recipient.canonicalAddress;
}
