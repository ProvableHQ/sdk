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

mod array;
mod bits;

pub mod encrypt;
pub use encrypt::EncryptionToolkit;

pub mod rest;
use crate::{
    Field,
    types::native::{CurrentNetwork, IdentifierNative},
};
pub use rest::{
    get,
    get_network,
    get_program_from_network,
    get_statepath_for_commitment,
    get_statepaths_for_commitments,
    latest_block_height,
    latest_program_edition,
    latest_stateroot,
};
use snarkvm_console::prelude::{Network, ToField};
use std::str::FromStr;

#[cfg(test)]
pub mod test;

/// Set test consensus version heights for testing.
///
/// @param {string | undefined} heights The block heights at which each consensus version applies. This input should be a simple csv list of block heights and there should be one number for each consensus version. If left undefined, the default test heights will be applied.
///
/// The list is validated on every call: it must contain exactly one entry per consensus version, every entry must parse as a u32, the first height must be 0, and every scheduled height must be strictly greater than the one before it. A height of 4294967295 (u32::MAX) marks a version as unscheduled, and every later version must then be unscheduled too. The heights are stored only by the first call; later calls are validated but return the heights already in effect.
///
/// An invalid list does not throw a JavaScript Error. It panics inside the wasm module: the reason is printed to the console by the panic hook and the call fails with `RuntimeError: unreachable`, leaving the module in an undefined state. Validate the list before passing it in.
///
/// @example
/// import { getOrInitConsensusVersionTestHeights } from '@provablehq/sdk';
///
/// Set the consensus version heights.
/// getOrInitConsensusVersionTestHeights("0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22");
#[wasm_bindgen::prelude::wasm_bindgen(js_name = getOrInitConsensusVersionTestHeights)]
pub fn get_or_init_consensus_version_heights(heights: Option<String>) -> js_sys::Array {
    // Call the underlying Rust function that returns [(ConsensusVersion, u32); N]
    let pairs = snarkvm_console::network::get_or_init_consensus_version_heights(heights);

    // Map to just the heights (u32) and convert to JS array
    pairs.iter().map(|(_, height)| wasm_bindgen::JsValue::from_f64(*height as f64)).collect::<js_sys::Array>()
}

/// Returns the maximum number of imports allowed in a program by the
/// snarkVM network implementation this SDK was built against.
///
/// @returns {number} The maximum number of program imports.
///
/// @example
/// import { getMaxProgramImports } from '@provablehq/sdk';
///
/// const maxImports = getMaxProgramImports();
#[wasm_bindgen::prelude::wasm_bindgen(js_name = getMaxProgramImports)]
pub fn get_max_program_imports() -> u32 {
    u32::try_from(CurrentNetwork::MAX_IMPORTS).expect("snarkVM MAX_IMPORTS must fit in a u32")
}

#[wasm_bindgen::prelude::wasm_bindgen(js_name = stringToField)]
pub fn string_to_field(string: &str) -> Result<Field, String> {
    Ok(Field::from(
        IdentifierNative::from_str(string).map_err(|e| e.to_string())?.to_field().map_err(|e| e.to_string())?,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use wasm_bindgen_test::*;

    #[wasm_bindgen_test]
    #[should_panic]
    fn test_set_genesis_block_non_zero_fails() {
        // Ascending, and one height per ConsensusVersion variant, so the only
        // rule this input breaks is the genesis height being non-zero. A list
        // of the wrong length panics too, which would let this test pass
        // without ever exercising the genesis check.
        get_or_init_consensus_version_heights(Some(
            "10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32".to_string(),
        ));
    }

    #[wasm_bindgen_test]
    fn test_string_to_field() {
        assert_eq!(string_to_field("transfer_a").unwrap().to_string(), "459830232632696923845236field");
        assert_eq!(string_to_field("transfer_b").unwrap().to_string(), "464552599115566569058932field");
    }

    #[wasm_bindgen_test]
    fn test_get_max_program_imports() {
        assert_eq!(get_max_program_imports(), u32::try_from(CurrentNetwork::MAX_IMPORTS).unwrap());
    }
}
