/**
 * Small drawings that show how each box type works, for the "Create a box" cards.
 * Decorative only: the card's title and text carry the meaning.
 *
 * Classes: line (neutral stroke), fill (soft), accent (fill), accent-line, text.
 */

/** Bigger box, bigger discount: three boxes growing, each with more off. */
function Tiered() {
	return (
		<>
			<rect
				className="mmbb-art-fill mmbb-art-line"
				x="10"
				y="36"
				width="22"
				height="18"
				rx="3"
			/>
			<rect
				className="mmbb-art-fill mmbb-art-line"
				x="46"
				y="26"
				width="26"
				height="28"
				rx="3"
			/>
			<rect
				className="mmbb-art-accent"
				x="86"
				y="14"
				width="30"
				height="40"
				rx="3"
			/>
			<text className="mmbb-art-text" x="21" y="30">
				5%
			</text>
			<text className="mmbb-art-text" x="59" y="20">
				10%
			</text>
			<text className="mmbb-art-text mmbb-art-text-accent" x="101" y="9">
				15%
			</text>
		</>
	);
}

/** Pick a box size: a 4-slot and a 6-slot box, one chosen. */
function Fixed() {
	const slots = ( x, y, cols, rows, cls ) => {
		const out = [];
		for ( let r = 0; r < rows; r++ ) {
			for ( let c = 0; c < cols; c++ ) {
				out.push(
					<rect
						key={ `${ x }-${ r }-${ c }` }
						className={ cls }
						x={ x + 6 + c * 14 }
						y={ y + 6 + r * 14 }
						width="10"
						height="10"
						rx="2"
					/>
				);
			}
		}
		return out;
	};
	return (
		<>
			<rect
				className="mmbb-art-line"
				x="8"
				y="20"
				width="40"
				height="34"
				rx="4"
			/>
			{ slots( 8, 20, 2, 2, 'mmbb-art-fill' ) }
			<rect
				className="mmbb-art-accent-line"
				x="58"
				y="12"
				width="56"
				height="42"
				rx="4"
			/>
			{ slots( 64, 14, 3, 2, 'mmbb-art-accent' ) }
		</>
	);
}

/** Set price bundle: three items and one price tag. */
function Bundle() {
	return (
		<>
			<rect
				className="mmbb-art-fill mmbb-art-line"
				x="8"
				y="22"
				width="20"
				height="20"
				rx="3"
			/>
			<rect
				className="mmbb-art-fill mmbb-art-line"
				x="32"
				y="22"
				width="20"
				height="20"
				rx="3"
			/>
			<rect
				className="mmbb-art-fill mmbb-art-line"
				x="56"
				y="22"
				width="20"
				height="20"
				rx="3"
			/>
			<path className="mmbb-art-line" d="M80 32 L88 32" />
			<path
				className="mmbb-art-accent"
				d="M92 20 H112 a4 4 0 0 1 4 4 V40 a4 4 0 0 1 -4 4 H92 L86 32 Z"
			/>
			<text className="mmbb-art-text mmbb-art-text-white" x="102" y="36">
				$30
			</text>
		</>
	);
}

/** Product bundle: a list of picks with ticks, one switched off. */
function Curated() {
	const row = ( y, on ) => (
		<g key={ y }>
			<rect
				className={ on ? 'mmbb-art-accent' : 'mmbb-art-line' }
				x="14"
				y={ y }
				width="10"
				height="10"
				rx="2"
			/>
			{ on ? (
				<path
					className="mmbb-art-tick"
					d={ `M16.5 ${ y + 5 } l2 2 l3.5 -4` }
				/>
			) : null }
			<rect
				className="mmbb-art-fill"
				x="30"
				y={ y }
				width="12"
				height="10"
				rx="2"
			/>
			<rect
				className="mmbb-art-fill"
				x="48"
				y={ y + 2 }
				width="40"
				height="6"
				rx="3"
			/>
		</g>
	);
	return (
		<>
			{ row( 8, true ) }
			{ row( 24, true ) }
			{ row( 40, false ) }
			<rect
				className="mmbb-art-accent"
				x="92"
				y="22"
				width="30"
				height="14"
				rx="7"
			/>
			<text className="mmbb-art-text mmbb-art-text-white" x="107" y="32">
				−10%
			</text>
		</>
	);
}

/** Frequently bought together: a product with ticked extras under its button. */
function Fbt() {
	return (
		<>
			<rect
				className="mmbb-art-fill mmbb-art-line"
				x="8"
				y="8"
				width="38"
				height="46"
				rx="3"
			/>
			<rect
				className="mmbb-art-fill"
				x="54"
				y="10"
				width="44"
				height="6"
				rx="3"
			/>
			<rect
				className="mmbb-art-line"
				x="54"
				y="20"
				width="30"
				height="8"
				rx="2"
			/>
			<path className="mmbb-art-line" d="M54 34 H116" />
			<rect
				className="mmbb-art-accent"
				x="54"
				y="39"
				width="7"
				height="7"
				rx="1.5"
			/>
			<rect
				className="mmbb-art-fill"
				x="64"
				y="38"
				width="10"
				height="9"
				rx="2"
			/>
			<text className="mmbb-art-text mmbb-art-text-accent" x="80" y="46">
				+
			</text>
			<rect
				className="mmbb-art-accent"
				x="86"
				y="39"
				width="7"
				height="7"
				rx="1.5"
			/>
			<rect
				className="mmbb-art-fill"
				x="96"
				y="38"
				width="10"
				height="9"
				rx="2"
			/>
		</>
	);
}

/** Preference quiz: a question with answer cards, then a picked set. */
function Quiz() {
	return (
		<>
			<rect
				className="mmbb-art-fill"
				x="8"
				y="10"
				width="50"
				height="6"
				rx="3"
			/>
			<rect
				className="mmbb-art-line"
				x="8"
				y="22"
				width="14"
				height="18"
				rx="2"
			/>
			<rect
				className="mmbb-art-accent-line"
				x="26"
				y="22"
				width="14"
				height="18"
				rx="2"
			/>
			<rect
				className="mmbb-art-line"
				x="44"
				y="22"
				width="14"
				height="18"
				rx="2"
			/>
			<rect
				className="mmbb-art-accent"
				x="8"
				y="48"
				width="24"
				height="3"
				rx="1.5"
			/>
			<rect
				className="mmbb-art-fill"
				x="34"
				y="48"
				width="24"
				height="3"
				rx="1.5"
			/>
			<path
				className="mmbb-art-accent-line"
				d="M66 32 H78 M74 28 L78 32 L74 36"
			/>
			<rect
				className="mmbb-art-accent"
				x="86"
				y="12"
				width="28"
				height="9"
				rx="2"
			/>
			<rect
				className="mmbb-art-accent"
				x="86"
				y="25"
				width="28"
				height="9"
				rx="2"
			/>
			<rect
				className="mmbb-art-accent"
				x="86"
				y="38"
				width="28"
				height="9"
				rx="2"
			/>
		</>
	);
}

const ART = {
	tiered: Tiered,
	fixed: Fixed,
	bundle: Bundle,
	curated: Curated,
	fbt: Fbt,
	quiz: Quiz,
};

/**
 * The drawing for one box type, or nothing for an unknown type.
 *
 * @param {Object} props
 * @param {string} props.type Stored `config.type`.
 */
export default function BoxTypeArt( { type } ) {
	const Art = ART[ type ];
	if ( ! Art ) {
		return null;
	}
	return (
		<svg
			className="mmbb-type-art"
			viewBox="0 0 124 64"
			aria-hidden="true"
			focusable="false"
		>
			<Art />
		</svg>
	);
}
