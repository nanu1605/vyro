//! A small picture of what is behind Clokrix's window (3.1), for the accent that follows it:
//! ScreenCaptureKit's picture of the part of the screen the window covers, with Clokrix's own
//! windows left out, made small by macOS (`crate::behind` says which part and how small).
//!
//! It needs the Screen Recording permission (System Settings → Privacy & Security); without it
//! there is no picture. The picture is read for its colour and dropped: nothing is kept but the
//! last one's pixels, and nothing is sent anywhere.

use std::ffi::c_void;
use std::sync::mpsc;
use std::time::Duration;

use block2::RcBlock;
use objc2::rc::{autoreleasepool, Retained};
use objc2::runtime::AnyObject;
use objc2::{msg_send, AnyThread};
use objc2_core_foundation::{CGPoint, CGRect, CGSize};
use objc2_core_graphics::{
    CGDataProvider, CGImage, CGPreflightScreenCaptureAccess, CGRequestScreenCaptureAccess,
};
use objc2_foundation::{NSArray, NSError};
use objc2_screen_capture_kit::{
    SCContentFilter, SCRunningApplication, SCScreenshotManager, SCShareableContent,
    SCStreamConfiguration, SCWindow,
};

use crate::behind::{display_of, output_size, source_rect, Frame, Picture};

/// How long to wait for ScreenCaptureKit's answer.
const WAIT: Duration = Duration::from_secs(2);

/// Whether Clokrix may take pictures of the screen (Screen Recording is on for it).
pub fn allowed() -> bool {
    CGPreflightScreenCaptureAccess()
}

/// Asks for Screen Recording: macOS shows its prompt the first time only. Whether it is on now.
pub fn ask() -> bool {
    CGRequestScreenCaptureAccess()
}

/// The number macOS gives the window whose `NSWindow` is `ns_window`.
///
/// # Safety
/// `ns_window` is an `NSWindow`, or null.
pub unsafe fn window_number(ns_window: *mut c_void) -> Option<u32> {
    // SAFETY: an NSWindow, as the caller says, or null.
    let w = unsafe { ns_window.cast::<AnyObject>().as_ref() }?;
    // SAFETY: `windowNumber` takes nothing and returns an NSInteger.
    let n: isize = unsafe { msg_send![w, windowNumber] };
    u32::try_from(n).ok().filter(|n| *n > 0)
}

/// A value made on ScreenCaptureKit's queue, handed to the thread waiting for it.
struct Handed<T>(T);
// SAFETY: the content is not changed after ScreenCaptureKit hands it over, and only the waiting
// thread uses it from then on.
unsafe impl<T> Send for Handed<T> {}

fn frame(r: CGRect) -> Frame {
    Frame {
        x: r.origin.x,
        y: r.origin.y,
        w: r.size.width,
        h: r.size.height,
    }
}

/// The windows, displays and apps on screen now.
pub(crate) fn on_screen() -> Option<Retained<SCShareableContent>> {
    let (tx, rx) = mpsc::sync_channel(1);
    let done = RcBlock::new(move |content: *mut SCShareableContent, _: *mut NSError| {
        // SAFETY: the content, if any, is a live object; retained for the waiting thread.
        let content = unsafe { Retained::retain(content) };
        let _ = tx.try_send(Handed(content));
    });
    // SAFETY: the handler is called once, with the content or an error.
    unsafe {
        SCShareableContent::getShareableContentExcludingDesktopWindows_onScreenWindowsOnly_completionHandler(
            false, true, &done,
        );
    }
    rx.recv_timeout(WAIT).ok()?.0
}

/// The image's BGRA pixels, as ScreenCaptureKit gives a picture of the screen.
fn pixels(image: &CGImage) -> Option<Picture> {
    let image = Some(image);
    if CGImage::bits_per_pixel(image) != 32 {
        return None;
    }
    let data = CGDataProvider::data(CGImage::data_provider(image).as_deref())?;
    Some(Picture {
        width: u32::try_from(CGImage::width(image)).ok()?,
        height: u32::try_from(CGImage::height(image)).ok()?,
        pitch: CGImage::bytes_per_row(image),
        bgra: data.to_vec(),
    })
}

fn screenshot(filter: &SCContentFilter, config: &SCStreamConfiguration) -> Option<Picture> {
    let (tx, rx) = mpsc::sync_channel(1);
    let done = RcBlock::new(move |image: *mut CGImage, _: *mut NSError| {
        // SAFETY: the image, if any, lives for the handler's call; its pixels are copied out.
        let picture = unsafe { image.as_ref() }.and_then(pixels);
        let _ = tx.try_send(picture);
    });
    // SAFETY: the handler is called once, with the image or an error.
    unsafe {
        SCScreenshotManager::captureImageWithFilter_configuration_completionHandler(
            filter,
            config,
            Some(&done),
        );
    }
    rx.recv_timeout(WAIT).ok()?
}

/// A small picture of what shows under the window numbered `window` (Clokrix's), with every
/// window of Clokrix's own left out. `None` without Screen Recording, or when the window is not
/// on screen.
pub fn under(window: u32) -> Option<Picture> {
    autoreleasepool(|_| {
        let content = on_screen()?;
        // SAFETY (each call below): ScreenCaptureKit's getters and initialisers, called with
        // live objects from the content just read.
        let mine = unsafe { content.windows() }
            .iter()
            .find(|w| unsafe { w.windowID() } == window)?;
        let at = frame(unsafe { mine.frame() });
        let displays = unsafe { content.displays() }.to_vec();
        let frames: Vec<Frame> = displays
            .iter()
            .map(|d| frame(unsafe { d.frame() }))
            .collect();
        let i = display_of(at, &frames)?;
        let part = source_rect(at, frames[i])?;
        let pid = i32::try_from(std::process::id()).ok()?;
        let own: Vec<Retained<SCRunningApplication>> = unsafe { content.applications() }
            .iter()
            .filter(|a| unsafe { a.processID() } == pid)
            .collect();
        let filter = unsafe {
            SCContentFilter::initWithDisplay_excludingApplications_exceptingWindows(
                SCContentFilter::alloc(),
                &displays[i],
                &NSArray::from_retained_slice(&own),
                &NSArray::<SCWindow>::new(),
            )
        };
        let (w, h) = output_size(part.w, part.h);
        let config = unsafe { SCStreamConfiguration::new() };
        unsafe {
            config.setSourceRect(CGRect {
                origin: CGPoint {
                    x: part.x,
                    y: part.y,
                },
                size: CGSize {
                    width: part.w,
                    height: part.h,
                },
            });
            config.setWidth(w);
            config.setHeight(h);
            config.setShowsCursor(false);
        }
        screenshot(&filter, &config)
    })
}
