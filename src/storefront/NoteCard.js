import { __, sprintf } from '@wordpress/i18n';

/**
 * A live preview of the gift note: how it will read on the card in the box.
 * Lines that are empty are left out.
 *
 * @param {Object} props
 * @param {string} props.to      Who the gift is for.
 * @param {string} props.from    Who it is from.
 * @param {string} props.message The note.
 */
export default function NoteCard( { to = '', from = '', message = '' } ) {
	const who = to.trim();
	const sender = from.trim();
	const text = message.trim();
	const empty = ! who && ! sender && ! text;
	return (
		<div
			className="mmbb-note"
			role="group"
			aria-label={ __(
				'Note preview',
				'productboxes-mix-and-match-box-builder'
			) }
		>
			{ empty ? (
				<p className="mmbb-note__empty">
					{ __(
						'Your note shows here as you type.',
						'productboxes-mix-and-match-box-builder'
					) }
				</p>
			) : (
				<>
					{ who ? (
						<p className="mmbb-note__to">
							{ sprintf(
								/* translators: %s: Name of the person the gift is for. */
								__(
									'Dear %s,',
									'productboxes-mix-and-match-box-builder'
								),
								who
							) }
						</p>
					) : null }
					{ text ? (
						<p className="mmbb-note__text">{ text }</p>
					) : null }
					{ sender ? (
						<p className="mmbb-note__from">
							{ sprintf(
								/* translators: %s: Name of the person sending the gift. */
								__(
									'With love, %s',
									'productboxes-mix-and-match-box-builder'
								),
								sender
							) }
						</p>
					) : null }
				</>
			) }
		</div>
	);
}
