import sinon from "sinon";
import { expect } from "chai";
import {
    FunctionKeyPair,
    parsePaymentRecipient,
    PaymentRecipientError,
    PaymentRecipientInput,
    PrivateKey,
    ProgramManager,
    ProgramManagerBase,
    ProvingKey,
    PUBLIC_TRANSFER,
    RecordPlaintext,
    Transaction,
    VerifyingKey,
} from "@provablehq/sdk/%%NETWORK%%.js";

const ADDRESS =
    "aleo1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u";
const EXCHANGE =
    "aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u";

describe("ARC-0031 credits transfer boundary", () => {
    let manager: ProgramManager;
    let privateKey: PrivateKey;
    let build: sinon.SinonStub;
    let feePublic: sinon.SinonStub;
    let feePrivate: sinon.SinonStub;
    let keys: sinon.SinonStub;
    let records: sinon.SinonStub;
    const keyPair: FunctionKeyPair = [{} as ProvingKey, {} as VerifyingKey];
    const amountRecord = { nonce: () => "amount-nonce" } as RecordPlaintext;
    const feeRecord = { nonce: () => "fee-nonce" } as RecordPlaintext;
    const transaction = { toString: () => "transaction" } as Transaction;

    beforeEach(() => {
        manager = new ProgramManager();
        privateKey = new PrivateKey();
        feePublic = sinon
            .stub(manager.keyProvider, "feePublicKeys")
            .resolves(keyPair);
        feePrivate = sinon
            .stub(manager.keyProvider, "feePrivateKeys")
            .resolves(keyPair);
        keys = sinon
            .stub(manager.keyProvider, "transferKeys")
            .resolves(keyPair);
        records = sinon.stub(manager, "getCreditsRecord");
        records.callsFake(async (_amount, _nonces, record) => record);
        sinon
            .stub(
                manager as unknown as {
                    ensureInclusionKeys: () => Promise<void>;
                },
                "ensureInclusionKeys",
            )
            .resolves();
        // Test the actual TS orchestration with real validation and a stubbed prover.
        build = sinon
            .stub(ProgramManagerBase, "buildTransferTransaction")
            .resolves(transaction);
    });

    afterEach(() => {
        sinon.restore();
        privateKey.free();
    });

    const send = (
        recipient: PaymentRecipientInput,
        transferType: string,
        privateFee = false,
    ) =>
        manager.buildTransferTransaction(
            1,
            recipient,
            transferType,
            0,
            privateFee,
            undefined,
            amountRecord,
            feeRecord,
            privateKey,
        );

    for (const method of [
        "public",
        "transfer_public",
        "transferPublic",
        "privateToPublic",
        "transfer_private_to_public",
        "transferPrivateToPublic",
        "public_as_signer",
        "transfer_public_as_signer",
        "transferPublicAsSigner",
        "publicAsSigner",
    ]) {
        for (const privateFee of [false, true]) {
            it(`passes canonical input to ${method} with ${privateFee ? "private" : "public"} fees`, async () => {
                expect(await send(EXCHANGE, method, privateFee)).to.equal(
                    transaction,
                );
                expect(build.calledOnce).to.equal(true);
                const args = build.firstCall.args;
                expect(args[2]).to.equal(ADDRESS);
                expect(args[3]).to.equal(method);
                expect(args[4]).to.equal(
                    method.includes("rivate") ? amountRecord : undefined,
                );
                expect(args[6]).to.equal(privateFee ? feeRecord : undefined);
                expect(feePrivate.calledOnce).to.equal(privateFee);
                expect(feePublic.calledOnce).to.equal(!privateFee);
            });
        }
    }

    for (const method of [
        "private",
        "transfer_private",
        "transferPrivate",
        "publicToPrivate",
        "transfer_public_to_private",
        "transferPublicToPrivate",
    ]) {
        it(`refuses ${method} before key lookup, record selection, or proving`, async () => {
            const recipients: PaymentRecipientInput[] = [
                EXCHANGE,
                parsePaymentRecipient(EXCHANGE),
                {
                    ...parsePaymentRecipient(ADDRESS),
                    recipientRequirement: "public",
                },
                {
                    ...parsePaymentRecipient(EXCHANGE),
                    recipientRequirement: "unspecified",
                },
            ];
            for (const recipient of recipients) {
                let failure: unknown;
                try {
                    await send(recipient, method);
                } catch (error) {
                    failure = error;
                }
                expect(failure).to.be.instanceOf(PaymentRecipientError);
                expect((failure as PaymentRecipientError).code).to.equal(
                    "public_delivery_required",
                );
            }
            expect(
                feePublic.called ||
                    feePrivate.called ||
                    keys.called ||
                    records.called ||
                    build.called,
            ).to.equal(false);
        });
    }

    it("does not let mutable exported transfer metadata override delivery semantics", async () => {
        PUBLIC_TRANSFER.add("private");
        try {
            let failure: unknown;
            try {
                await send(EXCHANGE, "private");
            } catch (error) {
                failure = error;
            }
            expect(failure).to.be.instanceOf(PaymentRecipientError);
            expect((failure as PaymentRecipientError).code).to.equal(
                "public_delivery_required",
            );
            expect(build.called || feePublic.called).to.equal(false);
        } finally {
            PUBLIC_TRANSFER.delete("private");
        }
    });

    it("rejects malformed marked inputs before preparation", async () => {
        for (const recipient of [
            EXCHANGE.toUpperCase(),
            EXCHANGE + "\n",
            " " + EXCHANGE,
        ]) {
            let failure: unknown;
            try {
                await send(recipient, "public");
            } catch (error) {
                failure = error;
            }
            expect(failure).to.be.instanceOf(PaymentRecipientError);
            expect((failure as PaymentRecipientError).code).to.equal(
                "invalid_address",
            );
        }
        expect(feePublic.called || keys.called || build.called).to.equal(false);
    });

    it("snapshots a caller-owned recipient before asynchronous preparation", async () => {
        const recipient = { ...parsePaymentRecipient(EXCHANGE) };
        feePublic.callsFake(async () => {
            recipient.suppliedAddress = "changed";
            recipient.canonicalAddress = "changed";
            recipient.recipientRequirement = "unspecified";
            return keyPair;
        });
        await send(recipient, "public");
        expect(build.firstCall.args[2]).to.equal(ADDRESS);
    });

    it("accepts JSON-restored recipients in the public convenience builders", async () => {
        const recipient = JSON.parse(
            JSON.stringify(parsePaymentRecipient(EXCHANGE)),
        );
        await manager.buildTransferPublicTransaction(
            1,
            recipient,
            0,
            privateKey,
        );
        expect(build.lastCall.args.slice(2, 4)).to.deep.equal([
            ADDRESS,
            "public",
        ]);
        await manager.buildTransferPublicAsSignerTransaction(
            1,
            recipient,
            0,
            privateKey,
        );
        expect(build.lastCall.args.slice(2, 4)).to.deep.equal([
            ADDRESS,
            "public_as_signer",
        ]);
    });

    it("enforces the requirement through transfer() before broadcast", async () => {
        const broadcast = sinon.stub(
            manager.networkClient,
            "submitTransaction",
        );
        let failure: unknown;
        try {
            await manager.transfer(
                1,
                EXCHANGE,
                "private",
                0,
                false,
                undefined,
                amountRecord,
                undefined,
                privateKey,
            );
        } catch (error) {
            failure = error;
        }
        expect(failure).to.be.instanceOf(PaymentRecipientError);
        expect(build.called || broadcast.called).to.equal(false);
    });

    it("keeps legacy unmarked transfer delivery choices and literal handling", async () => {
        for (const method of [
            "private",
            "publicToPrivate",
            "public",
            "privateToPublic",
        ]) {
            await send(ADDRESS, method);
            expect(build.lastCall.args.slice(2, 4)).to.deep.equal([
                ADDRESS,
                method,
            ]);
        }
        // Ordinary chain-literal validation remains in WASM, as before this feature.
        await send(ADDRESS.toUpperCase(), "public");
        expect(build.lastCall.args[2]).to.equal(ADDRESS.toUpperCase());
    });
});
