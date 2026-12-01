import { bech32m } from "@scure/base";
import { Address } from "./wasm.js";

/** A payment instruction, separate from the recipient's on-chain identity. */
export type RecipientRequirement = "unspecified" | "public";

/** Retain all three fields through payment review, storage, and retries. */
export interface PaymentRecipient {
    /** The validated aleo1 address used for chain inputs and identity comparisons. */
    readonly canonicalAddress: string;
    /** The original, validated address, including an ARC-0031 marker if supplied. */
    readonly suppliedAddress: string;
    readonly recipientRequirement: RecipientRequirement;
}

/** A supplied address or a previously parsed (including JSON-restored) recipient. */
export type PaymentRecipientInput = string | PaymentRecipient;

/** Actual recipient delivery, established by the integration building the payment. */
export type PaymentDelivery = "public" | "private" | "unknown";

export type PaymentRecipientErrorCode =
    | "invalid_address"
    | "invalid_recipient"
    | "public_delivery_required"
    | "unknown_delivery";

/** Errors never include the recipient's address. */
export class PaymentRecipientError extends Error {
    constructor(
        readonly code: PaymentRecipientErrorCode,
        message: string,
    ) {
        super(message);
        this.name = "PaymentRecipientError";
    }
}

/**
 * Validate an Aleo payment recipient, including ARC-0031 exchange addresses.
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

/** Encode ARC-0031 by inserting x after aleo, preserving the v1 checksum. */
export function encodeExchangeAddress(input: PaymentRecipientInput): string {
    const { canonicalAddress } = parsePaymentRecipient(input);
    return canonicalAddress.slice(0, 4) + "x" + canonicalAddress.slice(4);
}

/**
 * Resolve a payment instruction to a canonical chain input, checking delivery.
 *
 * `delivery` describes the actual recipient output, independently of source
 * funds and fee visibility. For custom tokens, routers, bridges, and swaps the
 * integration must establish this from known deployment behavior. A function
 * name or ARC interface signature alone is insufficient. Pass "unknown" when
 * delivery cannot be established; public-only recipients will be refused.
 *
 * Keep the PaymentRecipient in application state; the returned bare address
 * carries no instruction. Generic execution/proving APIs do not apply this
 * policy automatically or rewrite marked literals.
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
