// SPDX-License-Identifier: AGPL-3.0-or-later

import {CARD_LIMITS, httpAddress, IMAGE_FILE_TYPES, imageDisplaySrc} from '@app/features/forge/board/BoardHelpers';
import {CARD_TEXT} from '@app/features/forge/board/BoardText';
import {type Draft, keyed, type SetDraft} from '@app/features/forge/board/CardDraft';
import styles from '@app/features/forge/board/CardEditModal.module.css';
import {openImagePreview} from '@app/features/forge/board/ImagePreviewModal';
import {openDocs, pageHref} from '@app/features/forge/docs/DocNavigation';
import {CARD_PAGES_TEXT, DOCS_TEXT} from '@app/features/forge/docs/DocsText';
import type {Card, CardImage, CardLink, ChecklistItem} from '@app/features/forge/projects/ProjectTypes';
import {openExternalUrlWithWarning} from '@app/features/messaging/utils/ExternalLinkUtils';
import {Button} from '@app/features/ui/button/Button';
import {Checkbox} from '@app/features/ui/checkbox/Checkbox';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {ArrowSquareOutIcon, FileTextIcon, ImageIcon, PaperclipIcon, PlusIcon, TrashIcon} from '@phosphor-icons/react';
import type React from 'react';
import {useRef} from 'react';

interface SectionProps {
	draft: Draft;
	setDraft: SetDraft;
	readOnly: boolean;
}

function RemoveButton({onClick}: {onClick: () => void}) {
	const {i18n} = useLingui();
	return (
		<Button
			variant="ghost"
			small
			square
			icon={<TrashIcon size={16} data-flx="forge.board.card-sections.remove-button.trash-icon" />}
			aria-label={i18n._(CARD_TEXT.remove)}
			onClick={onClick}
			data-flx="forge.board.card-sections.remove-button.button.click"
		/>
	);
}

function Section({title, children}: {title: string; children: React.ReactNode}) {
	return (
		<section className={styles.section} data-flx="forge.board.card-sections.section.section">
			<h3 className={styles.sectionTitle} data-flx="forge.board.card-sections.section.section-title">
				{title}
			</h3>
			{children}
		</section>
	);
}

function AddButton({label, disabled, onClick}: {label: string; disabled?: boolean; onClick: () => void}) {
	return (
		<div className={styles.rowActions} data-flx="forge.board.card-sections.add-button.row-actions">
			<Button
				variant="secondary"
				small
				leftIcon={<PlusIcon size={14} data-flx="forge.board.card-sections.add-button.plus-icon" />}
				disabled={disabled}
				onClick={onClick}
				data-flx="forge.board.card-sections.add-button.button.click"
			>
				{label}
			</Button>
		</div>
	);
}

function OpenButton({address}: {address: string}) {
	const {i18n} = useLingui();
	return (
		<Button
			variant="secondary"
			small
			disabled={!address}
			leftIcon={<ArrowSquareOutIcon size={14} data-flx="forge.board.card-sections.open-button.arrow-square-out-icon" />}
			onClick={() => openExternalUrlWithWarning(address)}
			data-flx="forge.board.card-sections.open-button.button.open-external-url-with-warning"
		>
			{i18n._(CARD_TEXT.openLink)}
		</Button>
	);
}

export function ChecklistSection({draft, setDraft, readOnly}: SectionProps) {
	const {i18n} = useLingui();
	if (readOnly && draft.checklist.length === 0) return null;
	const update = (key: number, change: Partial<ChecklistItem>) =>
		setDraft((d) => ({...d, checklist: d.checklist.map((item) => (item.key === key ? {...item, ...change} : item))}));
	return (
		<Section title={i18n._(CARD_TEXT.checklist)} data-flx="forge.board.card-sections.checklist-section.section">
			{draft.checklist.map((item) => (
				<div key={item.key} className={styles.row} data-flx="forge.board.card-sections.checklist-section.row">
					<Checkbox
						checked={item.done}
						disabled={readOnly}
						onChange={(done) => update(item.key, {done})}
						aria-label={i18n._(CARD_TEXT.taskDone)}
						data-flx="forge.board.card-sections.checklist-section.checkbox.update"
					/>
					<div className={styles.rowGrow} data-flx="forge.board.card-sections.checklist-section.row-grow">
						<Input
							value={item.text}
							maxLength={CARD_LIMITS.checklistText}
							placeholder={i18n._(CARD_TEXT.task)}
							disabled={readOnly}
							onChange={(event) => update(item.key, {text: event.target.value})}
							data-flx="forge.board.card-sections.checklist-section.input.update"
						/>
					</div>
					{!readOnly && (
						<RemoveButton
							onClick={() => setDraft((d) => ({...d, checklist: d.checklist.filter((row) => row.key !== item.key)}))}
							data-flx="forge.board.card-sections.checklist-section.remove-button.set-draft"
						/>
					)}
				</div>
			))}
			{!readOnly && (
				<AddButton
					label={i18n._(CARD_TEXT.addTask)}
					disabled={draft.checklist.length >= CARD_LIMITS.checklist}
					onClick={() => setDraft((d) => ({...d, checklist: [...d.checklist, keyed({text: '', done: false})]}))}
					data-flx="forge.board.card-sections.checklist-section.add-button.set-draft"
				/>
			)}
		</Section>
	);
}

export function LinksSection({draft, setDraft, readOnly}: SectionProps) {
	const {i18n} = useLingui();
	if (readOnly && draft.links.length === 0) return null;
	const update = (key: number, change: Partial<CardLink>) =>
		setDraft((d) => ({...d, links: d.links.map((link) => (link.key === key ? {...link, ...change} : link))}));
	return (
		<Section title={i18n._(CARD_TEXT.links)} data-flx="forge.board.card-sections.links-section.section">
			{draft.links.map((link) => (
				<div key={link.key} className={styles.row} data-flx="forge.board.card-sections.links-section.row">
					<div className={styles.rowGrow} data-flx="forge.board.card-sections.links-section.row-grow">
						<Input
							value={link.label}
							maxLength={CARD_LIMITS.linkLabel}
							placeholder={i18n._(CARD_TEXT.linkLabel)}
							disabled={readOnly}
							onChange={(event) => update(link.key, {label: event.target.value})}
							data-flx="forge.board.card-sections.links-section.input.update"
						/>
					</div>
					<div className={styles.rowGrow} data-flx="forge.board.card-sections.links-section.row-grow--2">
						<Input
							type="url"
							value={link.url}
							maxLength={CARD_LIMITS.url}
							placeholder={i18n._(CARD_TEXT.linkUrl)}
							disabled={readOnly}
							onChange={(event) => update(link.key, {url: event.target.value})}
							data-flx="forge.board.card-sections.links-section.input.update.url"
						/>
					</div>
					<OpenButton address={httpAddress(link.url)} data-flx="forge.board.card-sections.links-section.open-button" />
					{!readOnly && (
						<RemoveButton
							onClick={() => setDraft((d) => ({...d, links: d.links.filter((row) => row.key !== link.key)}))}
							data-flx="forge.board.card-sections.links-section.remove-button.set-draft"
						/>
					)}
				</div>
			))}
			{!readOnly && (
				<AddButton
					label={i18n._(CARD_TEXT.addLink)}
					disabled={draft.links.length >= CARD_LIMITS.links}
					onClick={() => setDraft((d) => ({...d, links: [...d.links, keyed({label: '', url: ''})]}))}
					data-flx="forge.board.card-sections.links-section.add-button.set-draft"
				/>
			)}
		</Section>
	);
}

export function PullRequestsSection({draft, setDraft, readOnly}: SectionProps) {
	const {i18n} = useLingui();
	if (readOnly && draft.pullRequests.length === 0) return null;
	return (
		<Section title={i18n._(CARD_TEXT.pullRequests)} data-flx="forge.board.card-sections.pull-requests-section.section">
			{draft.pullRequests.map((row) => (
				<div key={row.key} className={styles.row} data-flx="forge.board.card-sections.pull-requests-section.row">
					<div className={styles.rowGrow} data-flx="forge.board.card-sections.pull-requests-section.row-grow">
						<Input
							type="url"
							value={row.url}
							maxLength={CARD_LIMITS.url}
							placeholder={i18n._(CARD_TEXT.linkUrl)}
							aria-label={i18n._(CARD_TEXT.pullRequests)}
							disabled={readOnly}
							onChange={(event) =>
								setDraft((d) => ({
									...d,
									pullRequests: d.pullRequests.map((pr) =>
										pr.key === row.key ? {...pr, url: event.target.value} : pr,
									),
								}))
							}
							data-flx="forge.board.card-sections.pull-requests-section.input.set-draft.url"
						/>
					</div>
					<OpenButton
						address={httpAddress(row.url)}
						data-flx="forge.board.card-sections.pull-requests-section.open-button"
					/>
					{!readOnly && (
						<RemoveButton
							onClick={() => setDraft((d) => ({...d, pullRequests: d.pullRequests.filter((pr) => pr.key !== row.key)}))}
							data-flx="forge.board.card-sections.pull-requests-section.remove-button.set-draft"
						/>
					)}
				</div>
			))}
			{!readOnly && (
				<AddButton
					label={i18n._(CARD_TEXT.addPullRequest)}
					disabled={draft.pullRequests.length >= CARD_LIMITS.pullRequests}
					onClick={() => setDraft((d) => ({...d, pullRequests: [...d.pullRequests, keyed({url: ''})]}))}
					data-flx="forge.board.card-sections.pull-requests-section.add-button.set-draft"
				/>
			)}
		</Section>
	);
}

export function ImagesSection({
	draft,
	setDraft,
	readOnly,
	processing,
	onFiles,
}: SectionProps & {processing: boolean; onFiles: (files: Array<File>) => void}) {
	const {i18n} = useLingui();
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	if (readOnly && draft.images.length === 0) return null;
	const full = draft.images.length >= CARD_LIMITS.images;
	const update = (key: number, change: Partial<CardImage>) =>
		setDraft((d) => ({...d, images: d.images.map((image) => (image.key === key ? {...image, ...change} : image))}));
	return (
		<Section title={i18n._(CARD_TEXT.images)} data-flx="forge.board.card-sections.images-section.section">
			{draft.images.map((image) => {
				const shown = imageDisplaySrc(image.src);
				const alt = image.caption.trim() || i18n._(CARD_TEXT.attachedImage);
				const attached = image.src.startsWith('data:');
				return (
					<div key={image.key} className={styles.row} data-flx="forge.board.card-sections.images-section.row">
						{shown ? (
							<button
								type="button"
								className={styles.thumbButton}
								aria-label={`${i18n._(CARD_TEXT.enlarge)}: ${alt}`}
								onClick={() => openImagePreview(shown, alt)}
								data-flx="forge.board.card-sections.images-section.thumb-button.open-image-preview"
							>
								<img
									className={styles.thumb}
									src={shown}
									alt=""
									loading="lazy"
									referrerPolicy="no-referrer"
									data-flx="forge.board.card-sections.images-section.thumb"
								/>
							</button>
						) : (
							<span
								className={styles.thumbButton}
								aria-hidden
								data-flx="forge.board.card-sections.images-section.thumb-button"
							>
								<ImageIcon size={20} data-flx="forge.board.card-sections.images-section.image-icon" />
							</span>
						)}
						{!attached && (
							<div className={styles.rowGrow} data-flx="forge.board.card-sections.images-section.row-grow">
								<Input
									type="url"
									value={image.src}
									maxLength={CARD_LIMITS.url}
									placeholder={i18n._(CARD_TEXT.imageUrl)}
									disabled={readOnly}
									onChange={(event) => update(image.key, {src: event.target.value})}
									data-flx="forge.board.card-sections.images-section.input.update.url"
								/>
							</div>
						)}
						<div className={styles.rowGrow} data-flx="forge.board.card-sections.images-section.row-grow--2">
							<Input
								value={image.caption}
								maxLength={CARD_LIMITS.caption}
								placeholder={i18n._(CARD_TEXT.caption)}
								disabled={readOnly}
								onChange={(event) => update(image.key, {caption: event.target.value})}
								data-flx="forge.board.card-sections.images-section.input.update"
							/>
						</div>
						{!readOnly && (
							<RemoveButton
								onClick={() => setDraft((d) => ({...d, images: d.images.filter((row) => row.key !== image.key)}))}
								data-flx="forge.board.card-sections.images-section.remove-button.set-draft"
							/>
						)}
					</div>
				);
			})}
			{!readOnly && (
				<div className={styles.rowActions} data-flx="forge.board.card-sections.images-section.row-actions">
					<Button
						variant="secondary"
						small
						leftIcon={<PaperclipIcon size={14} data-flx="forge.board.card-sections.images-section.paperclip-icon" />}
						disabled={full || processing}
						submitting={processing}
						onClick={() => fileInputRef.current?.click()}
						data-flx="forge.board.card-sections.images-section.button.click"
					>
						{i18n._(CARD_TEXT.attachFiles)}
					</Button>
					<Button
						variant="secondary"
						small
						leftIcon={<PlusIcon size={14} data-flx="forge.board.card-sections.images-section.plus-icon" />}
						disabled={full}
						onClick={() => setDraft((d) => ({...d, images: [...d.images, keyed({src: '', caption: ''})]}))}
						data-flx="forge.board.card-sections.images-section.button.set-draft"
					>
						{i18n._(CARD_TEXT.addImageUrl)}
					</Button>
					{processing && (
						<span className={styles.hint} data-flx="forge.board.card-sections.images-section.hint">
							{i18n._(CARD_TEXT.processingImages)}
						</span>
					)}
					<input
						ref={fileInputRef}
						type="file"
						accept={IMAGE_FILE_TYPES.join(',')}
						multiple
						hidden
						aria-hidden
						onChange={(event) => {
							const files = Array.from(event.target.files ?? []);
							event.target.value = '';
							if (files.length) onFiles(files);
						}}
						data-flx="forge.board.card-sections.images-section.input.file"
					/>
				</div>
			)}
		</Section>
	);
}

/** The pages of Docs linked to the card; one opens in Docs (the card's dialogs close). */
export function PagesSection({slug, card}: {slug: string; card: Card}) {
	const {i18n} = useLingui();
	if (card.pages.length === 0) return null;
	return (
		<Section title={i18n._(CARD_PAGES_TEXT.title)} data-flx="forge.board.card-sections.pages-section.section">
			<ul className={styles.pageLinks} data-flx="forge.board.card-sections.pages-section.page-links">
				{card.pages.map((page) => {
					const title = page.title || i18n._(DOCS_TEXT.untitled);
					return (
						<li key={page.id} data-flx="forge.board.card-sections.pages-section.li">
							<a
								href={pageHref(slug, page.id)}
								className={styles.pageLink}
								aria-label={i18n._(CARD_PAGES_TEXT.open, {title})}
								onClick={(event) => {
									if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
									event.preventDefault();
									ModalCommands.popAll();
									openDocs(slug, page.id);
								}}
								data-flx="forge.board.card-sections.pages-section.page-link.open-docs"
							>
								{page.icon ? (
									<span aria-hidden data-flx="forge.board.card-sections.pages-section.span">
										{page.icon}
									</span>
								) : (
									<FileTextIcon
										size={16}
										aria-hidden
										data-flx="forge.board.card-sections.pages-section.file-text-icon"
									/>
								)}
								<bdi data-flx="forge.board.card-sections.pages-section.bdi">{title}</bdi>
							</a>
						</li>
					);
				})}
			</ul>
		</Section>
	);
}
