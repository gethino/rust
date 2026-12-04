use std::sync::LazyLock;

use laravel::time::civil::Date;
use typst::diag::{FileError, FileResult};
use typst::foundations::{Bytes, Datetime, Duration};
use typst::syntax::{DiagSpan, FileId, RootedPath, Source, VirtualPath, VirtualRoot};
use typst::text::{Font, FontBook};
use typst::utils::LazyHash;
use typst::{Library, LibraryExt, World, WorldExt};

const FONT_FILES: [&[u8]; 4] = [
    include_bytes!("../../resources/fonts/ibm-plex-sans-arabic/IBMPlexSansArabic-Regular.ttf"),
    include_bytes!("../../resources/fonts/ibm-plex-sans-arabic/IBMPlexSansArabic-Medium.ttf"),
    include_bytes!("../../resources/fonts/ibm-plex-sans-arabic/IBMPlexSansArabic-SemiBold.ttf"),
    include_bytes!("../../resources/fonts/ibm-plex-sans-arabic/IBMPlexSansArabic-Bold.ttf"),
];

const COMMON: &str = include_str!("../../resources/pdf/common.typ");

static LIBRARY: LazyLock<LazyHash<Library>> = LazyLock::new(|| LazyHash::new(Library::default()));

static FONTS: LazyLock<Vec<Font>> = LazyLock::new(|| {
    FONT_FILES
        .into_iter()
        .flat_map(|data| Font::iter(Bytes::new(data)))
        .collect()
});

static BOOK: LazyLock<LazyHash<FontBook>> = LazyLock::new(|| LazyHash::new(FontBook::from_fonts(FONTS.iter())));

/// A sealed Typst project: the template, the shared helpers, the invoice data and the logo, all in memory.
/// Typst never touches the filesystem or the network from here.
pub struct InvoiceWorld {
    main: Source,
    common: Source,
    data: (FileId, Bytes),
    logo: Option<(FileId, Bytes)>,
    today: Date,
}

impl InvoiceWorld {
    pub fn new(template: &'static str, data: Vec<u8>, logo: Option<(String, Vec<u8>)>, today: Date) -> Self {
        Self {
            main: Source::new(file_id("/main.typ"), template.to_owned()),
            common: Source::new(file_id("/common.typ"), COMMON.to_owned()),
            data: (file_id("/data.json"), Bytes::new(data)),
            logo: logo.map(|(name, bytes)| (file_id(&format!("/{name}")), Bytes::new(bytes))),
            today,
        }
    }

    /// The template file and 1-based line a diagnostic points at.
    pub fn line(&self, span: DiagSpan) -> Option<(String, usize)> {
        let source = self.source(span.id()?).ok()?;
        let start = self.range(span)?.start;

        Some((
            source.id().vpath().get_with_slash().to_owned(),
            source.text()[..start].lines().count().max(1),
        ))
    }
}

impl World for InvoiceWorld {
    fn library(&self) -> &LazyHash<Library> {
        &LIBRARY
    }

    fn book(&self) -> &LazyHash<FontBook> {
        &BOOK
    }

    fn main(&self) -> FileId {
        self.main.id()
    }

    fn source(&self, id: FileId) -> FileResult<Source> {
        [&self.main, &self.common]
            .into_iter()
            .find(|source| source.id() == id)
            .cloned()
            .ok_or_else(|| not_found(id))
    }

    fn file(&self, id: FileId) -> FileResult<Bytes> {
        if let Ok(source) = self.source(id) {
            return Ok(Bytes::from_string(source.text().to_owned()));
        }

        [Some(&self.data), self.logo.as_ref()]
            .into_iter()
            .flatten()
            .find(|(file, _)| *file == id)
            .map(|(_, bytes)| bytes.clone())
            .ok_or_else(|| not_found(id))
    }

    fn font(&self, index: usize) -> Option<Font> {
        FONTS.get(index).cloned()
    }

    fn today(&self, _offset: Option<Duration>) -> Option<Datetime> {
        Datetime::from_ymd(
            self.today.year().into(),
            self.today.month().try_into().ok()?,
            self.today.day().try_into().ok()?,
        )
    }
}

fn file_id(path: &str) -> FileId {
    let path = VirtualPath::new(path).expect("PDF project paths are valid virtual paths");

    RootedPath::new(VirtualRoot::Project, path).intern()
}

fn not_found(id: FileId) -> FileError {
    FileError::NotFound(id.vpath().get_with_slash().into())
}
