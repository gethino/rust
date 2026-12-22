use laravel::inertia;
use laravel::model::update as save;
use laravel::prelude::*;

use crate::activity;
use crate::models::{Project, ProjectPolicy, ProjectStatus, TenantUser};

pub async fn store(mut project: Project) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ProjectPolicy::update, &project).await?;

    save!(project {
        status: ProjectStatus::Completed
    })
    .await?;
    activity::log("project.completed", Some(("project", project.id, &project.name)), None).await;
    inertia::flash("status", "project_completed")?;

    Ok(Redirect::back())
}

pub async fn destroy(mut project: Project) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(ProjectPolicy::update, &project).await?;

    save!(project {
        status: ProjectStatus::Active
    })
    .await?;
    activity::log("project.reopened", Some(("project", project.id, &project.name)), None).await;
    inertia::flash("status", "project_reopened")?;

    Ok(Redirect::back())
}
