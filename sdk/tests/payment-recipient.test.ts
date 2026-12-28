import { expect } from "chai";
import { bech32m } from "@scure/base";
import {
    Address,
    encodeExchangeAddress,
    parsePaymentRecipient,
    PaymentRecipient,
    PaymentRecipientError,
    PaymentRecipientInput,
    resolvePaymentRecipient,
} from "@provablehq/sdk/%%NETWORK%%.js";

const ADDRESS =
    "aleo1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u";
const EXCHANGE =
    "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u";

describe("ARC-0031 payment recipients", () => {
    it("keeps the same account identity and preserves the supplied instruction", () => {
        expect(parsePaymentRecipient(ADDRESS)).to.deep.equal({
            canonicalAddress: ADDRESS,
            suppliedAddress: ADDRESS,
            recipientRequirement: "unspecified",
        });
        const recipient = parsePaymentRecipient(EXCHANGE);
        expect(recipient).to.deep.equal({
            canonicalAddress: ADDRESS,
            suppliedAddress: EXCHANGE,
            recipientRequirement: "public",
        });
        expect(Object.isFrozen(recipient)).to.equal(true);
        expect(
            parsePaymentRecipient(JSON.parse(JSON.stringify(recipient))),
        ).to.deep.equal(recipient);
    });

    it("encodes the exchange marker without recomputing the checksum", () => {
        expect(encodeExchangeAddress(ADDRESS)).to.equal(EXCHANGE);
        expect(encodeExchangeAddress(EXCHANGE)).to.equal(EXCHANGE);
        expect(encodeExchangeAddress(parsePaymentRecipient(ADDRESS))).to.equal(
            EXCHANGE,
        );
    });

    const invalidAddresses = [
        // ARC vectors: the first has a valid checksum over aleox, which is forbidden.
        "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8q7y7vj3",
        "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5q",
        "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5",
        EXCHANGE.toUpperCase(),
        ADDRESS.toUpperCase(),
        EXCHANGE.replace("aleox", "aleoX"),
        "aleo1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw_5",
        EXCHANGE + "q",
        " " + EXCHANGE,
        EXCHANGE + " ",
        ADDRESS + "\n",
        EXCHANGE + "\n",
        EXCHANGE + "\u0000",
        EXCHANGE.replace("aleox1", "aleoy1"),
        EXCHANGE.replace("aleox1", "aleoxx1"),
        "",
        // Valid v1 checksum, but x = 1 cannot recover an address group point.
        "aleo1qyqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqhezjc8",
        "aleox1qyqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqhezjc8",
        bech32m.encodeFromBytes("aleo", new Uint8Array(32).fill(255)),
    ];

    for (const input of invalidAddresses) {
        it(`rejects invalid address ${JSON.stringify(input)}`, () => {
            for (const operation of [
                parsePaymentRecipient,
                encodeExchangeAddress,
            ]) {
                let failure: unknown;
                try {
                    operation(input);
                } catch (error) {
                    failure = error;
                }
                expect(failure).to.be.instanceOf(PaymentRecipientError);
                expect((failure as PaymentRecipientError).code).to.equal(
                    "invalid_address",
                );
                if (input)
                    expect((failure as Error).message).not.to.contain(input);
            }
        });
    }

    it("rejects checksummed payloads with nonzero padding bits", () => {
        const { words } = bech32m.decodeToBytes(ADDRESS);
        words[51] |= 1;
        const noncanonical = bech32m.encode("aleo", words);
        expect(() => parsePaymentRecipient(noncanonical)).to.throw(
            PaymentRecipientError,
        );
        expect(() =>
            parsePaymentRecipient(noncanonical.replace("aleo1", "aleox1")),
        ).to.throw(PaymentRecipientError);
    });

    it("revalidates stored addresses and rejects mismatched recipient identity", () => {
        const recipient = parsePaymentRecipient(EXCHANGE);
        const invalid = [
            null,
            undefined,
            {},
            123,
            { ...recipient, canonicalAddress: "another-account" },
            { ...recipient, suppliedAddress: EXCHANGE.toUpperCase() },
            { ...recipient, recipientRequirement: "private" },
            { ...recipient, recipientRequirement: undefined },
        ];
        for (const input of invalid) {
            expect(() =>
                parsePaymentRecipient(input as PaymentRecipientInput),
            ).to.throw(PaymentRecipientError);
        }
    });

    it("preserves explicit public requirements on canonical stored addresses", () => {
        const recipient: PaymentRecipient = {
            ...parsePaymentRecipient(ADDRESS),
            recipientRequirement: "public",
        };
        expect(parsePaymentRecipient(recipient).recipientRequirement).to.equal(
            "public",
        );
        expect(resolvePaymentRecipient(recipient, "public")).to.equal(ADDRESS);
        expect(() => resolvePaymentRecipient(recipient, "private")).to.throw(
            PaymentRecipientError,
        );
    });

    it("cannot downgrade a marked recipient by changing metadata", () => {
        const recipient: PaymentRecipient = {
            ...parsePaymentRecipient(EXCHANGE),
            recipientRequirement: "unspecified",
        };
        expect(parsePaymentRecipient(recipient).recipientRequirement).to.equal(
            "public",
        );
        expect(() => resolvePaymentRecipient(recipient, "private")).to.throw(
            PaymentRecipientError,
        );
        expect(() => resolvePaymentRecipient(recipient, "unknown")).to.throw(
            PaymentRecipientError,
        );
    });

    it("requires known public delivery for exchange recipients", () => {
        expect(resolvePaymentRecipient(EXCHANGE, "public")).to.equal(ADDRESS);
        for (const delivery of ["private", "unknown"] as const) {
            try {
                resolvePaymentRecipient(EXCHANGE, delivery);
                expect.fail("Expected payment refusal");
            } catch (error) {
                expect(error).to.be.instanceOf(PaymentRecipientError);
                expect((error as PaymentRecipientError).code).to.equal(
                    delivery === "private"
                        ? "public_delivery_required"
                        : "unknown_delivery",
                );
            }
        }
    });

    it("leaves delivery unconstrained for ordinary recipients", () => {
        for (const delivery of ["public", "private", "unknown"] as const) {
            expect(resolvePaymentRecipient(ADDRESS, delivery)).to.equal(
                ADDRESS,
            );
        }
        expect(() =>
            resolvePaymentRecipient(ADDRESS, "invalid" as never),
        ).to.throw(PaymentRecipientError);
    });

    it("does not broaden ordinary address validation", () => {
        expect(Address.isValid(EXCHANGE)).to.equal(false);
        expect(Address.isValid(ADDRESS)).to.equal(true);
        // Existing SDK address validation still lowercases; payment validation does not.
        expect(Address.isValid(ADDRESS.toUpperCase())).to.equal(true);
    });
});
