// Copyright (C) 2019-2025 Provable Inc.
// This file is part of the Provable SDK library.

// The Provable SDK library is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// The Provable SDK library is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.

// You should have received a copy of the GNU General Public License
// along with the Provable SDK library. If not, see <https://www.gnu.org/licenses/>.

//!
//! [![Crates.io](https://img.shields.io/crates/v/aleo-wasm.svg?color=neon)](https://crates.io/crates/aleo-wasm)
//! [![Authors](https://img.shields.io/badge/authors-Aleo-orange.svg)](https://provable.com)
//! [![License](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE.md)
//!
//! [![github]](https://github.com/ProvableHQ/sdk)&ensp;[![crates-io]](https://crates.io/crates/aleo-wasm)&ensp;[![docs-rs]](https://docs.rs/aleo-wasm/latest/aleo-wasm/)
//!
//! [github]: https://img.shields.io/badge/github-8da0cb?style=for-the-badge&labelColor=555555&logo=github
//! [crates-io]: https://img.shields.io/badge/crates.io-fc8d62?style=for-the-badge&labelColor=555555&logo=rust
//! [docs-rs]: https://img.shields.io/badge/docs.rs-66c2a5?style=for-the-badge&labelColor=555555&logo=docs.rs
//!
//! # Aleo Wasm
//!
//! Aleo JavaScript and WebAssembly bindings for building zero-knowledge web applications.
//!
//! `Rust` compiles easily to `WebAssembly` but creating the glue code necessary to use compiled WebAssembly binaries
//! from other languages such as JavaScript is a challenging task. `wasm-bindgen` is a tool that simplifies this process by
//! auto-generating JavaScript bindings to Rust code that has been compiled into WebAssembly.
//!
//! This crate uses `wasm-bindgen` to create JavaScript bindings to Aleo source code so that it can be used to create zero
//! knowledge proofs directly within `web browsers` and `NodeJS`.
//!
//! Functionality exposed by this crate includes:
//! * Aleo account management objects
//! * Aleo primitives such as `Records`, `Programs`, and `Transactions` and their associated helper methods
//! * A `ProgramManager` object that contains methods for authoring, deploying, and interacting with Aleo programs
//!
//! More information on these concepts can be found at the [Aleo Developer Hub](https://docs.leo-lang.org/concepts).
//!
//! ## Usage
//! The [wasm-pack](https://crates.io/crates/wasm-pack) tool is used to compile the Rust code in this crate into JavaScript
//! modules which can be imported into other JavaScript projects.
//!
//! #### Install Wasm-Pack
//! ```bash
//! curl https://rustwasm.github.io/wasm-pack/installer/init.sh -sSf | sh
//! ```
//!
//! ### Build Instructions
//! The general syntax for compiling rust into WebAssembly based JavaScript modules with
//! [wasm-pack](https://crates.io/crates/wasm-pack) is as follows:
//! ```bash
//! wasm-pack build --target <target> --out-dir <out-dir> -- --features <crate-features>
//! ```
//!
//! Invoking this command will build a JavaScript module in the current directory with the default name `pkg` (which can
//! be changed as necessary using the `--out-dir` flag). This folder can then be imported directly as a JavaScript module
//! by other JavaScript modules.
//!
//! There are 3 possible JavaScript modules that [wasm-pack](https://crates.io/crates/wasm-pack) can be used to generate
//! when run within this crate:
//! 1. **NodeJS module:** Used to build NodeJS applications.
//! 2. **Single-Threaded browser module:** Used to build browser-based web applications.
//! 3. **Multi-Threaded browser module:** Used to build browser-based web applications which use web-worker based multi-threading to achieve significant performance increases.
//!
//! These 3 modules and how to build them are explained in more detail below.
//!
//! ### 1. NodeJS Module
//!
//! This module has the features of the NodeJS environment built-in. It is single-threaded and unfortunately cannot yet be
//! used to generate Aleo program executions or deployments due to current Aleo protocol limitations. It can however still
//! be used to perform Aleo account, record, and program management tasks.
//!
//! #### Build Instructions
//! ```bash
//! wasm-pack build --release --target nodejs -- --no-default-features
//! ```
//!
//! ### 2. Single-Threaded browser module
//!
//! This module is very similar to the NodeJS module, however it is built to make use browser-based JavaScript environments
//! and can be used for program execution and deployment.
//!
//! If used for program execution or deployment, it suggested to do so on a web-worker as these operations are long-running
//! and will cause a browser window to hang if run in the main thread.
//!
//! #### Build Instructions
//! ```bash
//! wasm-pack build --release --target web
//! ```
//!
//! If you are intending to use this for program execution or deployment, it is recommended to build
//! with maximum or close to maximum memory allocation (which is 4 gigabytes for wasm).
//!
//! ```bash
//! RUSTFLAGS='-C link-arg=--max-memory=4294967296' wasm-pack build --release --target web
//! ````
//!
//! ### 3. Multi-Threaded browser module
//!
//! This module is also built for browser-based JavaScript environments, however it is built to make use of Rust-native
//! threading via web-workers (using the approach outlined in the `rayon-wasm-bindgen` crate). It is the most complex to use,
//! but it will run significantly faster when performing Aleo program executions and deployments and should be the choice for
//! performance-critical applications.
//!
//! To build with threading enabled, it is necessary to use `nightly Rust` and set certain `RUSTFLAGS` to enable the
//! necessary threading features. The `wasm-pack` build command is shown below.
//! ```bash
//! # Set rustflags to enable atomics,
//! # bulk-memory, and mutable-globals.
//! # Also, set the maximum memory to
//! # 4294967296 bytes (4GB).
//! export RUSTFLAGS='-C target-feature=+atomics,+bulk-memory,+mutable-globals -C link-arg=--max-memory=4294967296'
//!
//! # Use rustup to run the following commands
//! # with the nightly version of Rust.
//! rustup run nightly \
//!
//! # Use wasm-pack to build the project.
//! # Specify the 'parallel' feature for
//! # multi-threading and the 'browser'
//! # feature to enable program execution
//! # and include necessary unstable options
//! # using -Z
//! wasm-pack build --release --target web --out-dir pkg-parallel \
//! -- --features "parallel, browser" -Z build-std=panic_abort,std
//! ```
//!
//! ## Testing
//!
//! Run tests in NodeJS
//! ```bash
//! wasm-pack test --node
//! ```
//!
//! Run tests in a browser
//! ```bash
//! wasm-pack test --[firefox/chrome/safari]
//! ```
//!
//! ## Building Web Apps
//!
//! Further documentation and tutorials as to how to use the modules built from this crate to build web apps  will be built
//! in the future. However - in the meantime, the [provable.tools](https://provable.tools) website is a good
//! example of how to use these modules to build a web app. Its source code can be found in the
//!

pub mod account;
pub use account::*;

pub mod algorithms;
pub use algorithms::*;

pub mod ledger;
pub use ledger::*;

pub mod programs;
pub use programs::*;

pub mod record;
pub use record::*;

pub mod synthesizer;
pub use synthesizer::*;

pub mod types;
pub use types::{Field, Group, Scalar};

#[cfg(not(test))]
mod thread_pool;

mod utilities;
#[cfg(test)]
pub use utilities::test;
pub use utilities::{
    EncryptionToolkit,
    get,
    get_max_program_imports,
    get_network,
    get_or_init_consensus_version_heights,
    get_program_from_network,
    get_statepath_for_commitment,
    get_statepaths_for_commitments,
    latest_block_height,
    latest_program_edition,
    latest_stateroot,
    string_to_field,
};

#[cfg(test)]
mod thread_pool {
    use std::future::Future;

    #[allow(dead_code)]
    #[allow(clippy::manual_async_fn)]
    pub fn spawn<A, F>(f: F) -> impl Future<Output = A>
    where
        A: Send + 'static,
        F: FnOnce() -> A + Send + 'static,
    {
        async move { f() }
    }
}

use wasm_bindgen::prelude::*;

use std::{
    str::FromStr,
    sync::atomic::{AtomicU8, Ordering},
};

use types::native::RecordPlaintextNative;

// Facilities for cross-platform logging in both web browsers and nodeJS.
// The raw FFI binding is private; the public `log` wrapper respects the
// configurable log level set via `setWasmLogLevel`.
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = "log")]
    fn console_log(s: &str);
}

/// Log levels mirror the TS-side `LogLevel` enum:
/// 0=silent, 1=error, 2=warn, 3=info (default), 4=debug.
const LOG_LEVEL_INFO: u8 = 3;
const LOG_LEVEL_DEBUG: u8 = 4;

static LOG_LEVEL: AtomicU8 = AtomicU8::new(LOG_LEVEL_INFO);

/// Log a message to the console, respecting the current WASM log level.
/// All existing `log()` call sites continue to work unchanged — they emit
/// at the "info" level and are silenced when the level is below info.
pub fn log(s: &str) {
    if LOG_LEVEL.load(Ordering::Relaxed) >= LOG_LEVEL_INFO {
        console_log(s);
    }
}

/// Set the WASM log level from JS. Called automatically by the SDK's
/// `setLogLevel(level)` to keep TS and WASM logging in sync.
/// Levels: 0=silent, 1=error, 2=warn, 3=info (default), 4=debug.
/// Values above 4 are clamped to debug.
#[wasm_bindgen(js_name = "setWasmLogLevel")]
pub fn set_wasm_log_level(level: u8) {
    LOG_LEVEL.store(level.min(LOG_LEVEL_DEBUG), Ordering::Relaxed);
}

#[macro_export]
macro_rules! array {
        ($($value:expr),*$(,)?) => {{
            let array = ::js_sys::Array::new();

            $(array.push(&::wasm_bindgen::JsValue::from($value));)*

            array
        }};
    }

#[macro_export]
macro_rules! object {
        ($($key:literal: $value:expr,)*) => {{
            let object = ::js_sys::Object::new();

            $(js_sys::Reflect::set(&object, &::wasm_bindgen::JsValue::from_str($key), &::wasm_bindgen::JsValue::from($value)).unwrap();)*

            object
        }};
    }

/// A trait providing convenient methods for accessing the amount of Aleo present in a record
pub trait Credits {
    /// Get the amount of credits in the record if the record possesses Aleo credits
    fn credits(&self) -> Result<f64, String> {
        Ok(self.microcredits()? as f64 / 1_000_000.0)
    }

    /// Get the amount of microcredits in the record if the record possesses Aleo credits
    fn microcredits(&self) -> Result<u64, String>;
}

impl Credits for RecordPlaintextNative {
    fn microcredits(&self) -> Result<u64, String> {
        match self
            .find(&[native::IdentifierNative::from_str("microcredits").map_err(|e| e.to_string())?])
            .map_err(|e| e.to_string())?
        {
            snarkvm_console::program::Entry::Private(native::PlaintextNative::Literal(
                native::LiteralNative::U64(amount),
                _,
            )) => Ok(*amount),
            _ => Err("The record provided does not contain a microcredits field".to_string()),
        }
    }
}

#[cfg(not(test))]
#[doc(hidden)]
pub use thread_pool::run_rayon_thread;
use types::native;

// Installed at module instantiation so every consumer gets readable panics.
// Hooked only in `initThreadPool`, single-threaded consumers (e.g. an MV3
// extension service worker, which cannot spawn workers) surface Rust panics as
// a bare `RuntimeError: unreachable` with the "panicked at ..." message lost.
#[cfg(not(test))]
#[wasm_bindgen(start)]
pub fn install_panic_hook() {
    set_panic_hook();
}

#[cfg(not(test))]
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = "error")]
    fn console_error(s: &str);
}

// Since snarkVM 5.0.0 a VM halt (e.g. a failed assertion or a division by
// zero) panics with a `VmHalt` payload instead of a string. Panic hooks only
// format `String` and `&str` payloads, so `console_error_panic_hook` alone
// would report the location of a halt without its message. This hook prints
// halts in the same shape as any other panic and defers to
// `console_error_panic_hook` for everything else.
//
// It must be set before the first halt: snarkVM wraps whichever hook is
// present then, and forwards uncaught halts to it.
#[cfg(not(test))]
fn set_panic_hook() {
    static SET_HOOK: std::sync::Once = std::sync::Once::new();
    SET_HOOK.call_once(|| {
        std::panic::set_hook(Box::new(|info| {
            let Some(halt) = info.payload().downcast_ref::<snarkvm_wasm::utilities::VmHalt>() else {
                return console_error_panic_hook::hook(info);
            };
            let location = info.location().map_or_else(|| "an unknown location".to_string(), ToString::to_string);
            let stack = js_sys::Reflect::get(&js_sys::Error::new(""), &JsValue::from_str("stack"))
                .ok()
                .and_then(|stack| stack.as_string())
                .unwrap_or_default();
            console_error(&format!("panicked at {location}:\n{halt}\n\nStack:\n\n{stack}\n\n"));
        }));
    });
}

#[cfg(not(test))]
#[wasm_bindgen(js_name = "initThreadPool")]
pub async fn init_thread_pool(url: web_sys::Url, num_threads: usize) -> Result<(), JsValue> {
    set_panic_hook();

    thread_pool::ThreadPool::builder().url(url).num_threads(num_threads).build_global().await?;

    Ok(())
}

#[cfg(test)]
mod log_level_tests {
    use super::*;

    // Combined into a single test because LOG_LEVEL is process-wide static.
    // Splitting into multiple #[test] functions would race under Rust's
    // default parallel test runner.
    #[test]
    fn log_level_state() {
        // Default level is info (3).
        assert_eq!(LOG_LEVEL.load(Ordering::Relaxed), LOG_LEVEL_INFO);

        // set_wasm_log_level stores the value.
        set_wasm_log_level(0);
        assert_eq!(LOG_LEVEL.load(Ordering::Relaxed), 0);
        set_wasm_log_level(4);
        assert_eq!(LOG_LEVEL.load(Ordering::Relaxed), 4);

        // set_wasm_log_level clamps values above debug.
        set_wasm_log_level(255);
        assert_eq!(LOG_LEVEL.load(Ordering::Relaxed), LOG_LEVEL_DEBUG);
        set_wasm_log_level(LOG_LEVEL_INFO);
    }
}
